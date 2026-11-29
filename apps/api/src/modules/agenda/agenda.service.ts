import {
  type Agenda,
  type AgendaBulkInput,
  type AgendaPushPayload,
  type AgendaPushSubscription,
  type AgendaSettings,
  agendaBulkSchema,
  agendaInstant,
  agendaLocalDate,
  agendaSettingsSchema,
  type CreateAgendaInput,
  createAgendaSchema,
  DEFAULT_AGENDA_SETTINGS,
  pushSubscriptionSchema,
  type SendAgendaPush,
  type ServiceCtx,
  type UpdateAgendaInput,
  updateAgendaSchema,
} from "@vynance/shared"
import type { UnitOfWork } from "../../db/unit-of-work"
import { NotFound, ValidationError } from "../../lib/errors"
import { logger } from "../../lib/logger"
import type { AgendaRepository } from "./agenda.repository"

type Deps = {
  repo: AgendaRepository
  uow: Pick<UnitOfWork<{ agenda: AgendaRepository }>, "withTransaction">
  newId: () => string
  now: () => Date
  publicKey: string | null
  sendPush: SendAgendaPush | null
  hash: (v: string) => string
}
export class AgendaService {
  private prunedAt = 0
  constructor(private readonly d: Deps) {}
  async list(ctx: ServiceCtx, from: string, to: string) {
    return { items: await this.d.repo.list(ctx, from, to) }
  }
  async settings(ctx: ServiceCtx): Promise<AgendaSettings> {
    return (
      (await this.d.repo.settings(ctx)) ?? { ...DEFAULT_AGENDA_SETTINGS, offsets: [...DEFAULT_AGENDA_SETTINGS.offsets] }
    )
  }
  async saveSettings(ctx: ServiceCtx, input: AgendaSettings) {
    const parsed = agendaSettingsSchema.parse(input)
    await this.d.repo.saveSettings(ctx, this.d.newId(), parsed)
    return parsed
  }
  async create(ctx: ServiceCtx, input: CreateAgendaInput): Promise<Agenda> {
    const parsed = createAgendaSchema.parse(input)
    const settings = await this.settings(ctx)
    const now = this.d.now().toISOString()
    const agenda: Agenda = {
      ...parsed,
      id: this.d.newId(),
      offsets: parsed.offsets ?? settings.offsets,
      timezone: settings.timezone,
      completed: false,
      cancelled: false,
      createdAt: now,
      updatedAt: now,
    }
    // Initialize preferences before the agenda write. Failure cannot report a saved
    // agenda as unsuccessful, and concurrent initialization never overwrites settings.
    await this.d.repo.ensureSettings(ctx, this.d.newId(), settings)
    await this.d.repo.insert(ctx, agenda)
    return agenda
  }
  async update(ctx: ServiceCtx, id: string, input: UpdateAgendaInput): Promise<Agenda> {
    const old = await this.d.repo.find(ctx, id)
    if (!old) throw new NotFound()
    const patch = updateAgendaSchema.parse(input)
    const updated = {
      ...old,
      ...patch,
      ...(patch.cancelled ? { completed: false } : patch.completed ? { cancelled: false } : {}),
      updatedAt: this.d.now().toISOString(),
    }
    await this.d.repo.replace(ctx, updated)
    return updated
  }
  async remove(ctx: ServiceCtx, id: string): Promise<void> {
    if (!(await this.d.repo.find(ctx, id))) throw new NotFound()
    await this.d.repo.remove(ctx, id, this.d.now())
  }
  async bulk(ctx: ServiceCtx, input: AgendaBulkInput) {
    const parsed = agendaBulkSchema.parse(input)
    return this.d.uow.withTransaction(async ({ agenda }) => {
      const items = await agenda.findMany(ctx, parsed.ids, parsed.action === "restore")
      if (items.length !== parsed.ids.length) throw new NotFound()
      await agenda.bulk(ctx, parsed, this.d.now())
      return { affected: items.length }
    })
  }
  pushConfig() {
    return { publicKey: this.d.publicKey }
  }
  async restore(ctx: ServiceCtx, id: string): Promise<void> {
    if (!(await this.d.repo.restore(ctx, id))) throw new NotFound()
  }
  async pushStatus(ctx: ServiceCtx, input: AgendaPushSubscription) {
    return { enabled: await this.d.repo.hasDevice(ctx.userId, this.d.hash(input.endpoint)) }
  }
  async subscribe(ctx: ServiceCtx, input: AgendaPushSubscription): Promise<void> {
    if (!this.d.sendPush) throw new ValidationError("push")
    const parsed = pushSubscriptionSchema.parse(input)
    await this.d.repo.subscribe(ctx.userId, this.d.newId(), this.d.hash(parsed.endpoint), parsed)
  }
  unsubscribe(ctx: ServiceCtx, input: AgendaPushSubscription) {
    return this.d.repo.unsubscribe(ctx.userId, this.d.hash(input.endpoint))
  }
  private async send(ctx: ServiceCtx, key: string, payload: AgendaPushPayload, now: Date): Promise<number> {
    if (!this.d.sendPush) return 0
    let count = 0
    for (const device of await this.d.repo.devices(ctx.userId)) {
      const eventKey = `${key}:${device.id}`
      if (!(await this.d.repo.claim(eventKey, ctx, now))) continue
      try {
        const result = await this.d.sendPush(
          device,
          device.privacyMode
            ? { ...payload, title: "Pengingat agenda", body: "Buka Vynance untuk melihat agenda kamu." }
            : payload,
        )
        if (result === "expired") await this.d.repo.removeDevice(device.id)
        await this.d.repo.delivered(eventKey, now)
        if (result === "sent") count++
      } catch (e) {
        logger.error("pengingat agenda gagal", { err: e instanceof Error ? e.name : "unknown" })
      }
    }
    return count
  }
  async remind(now: Date): Promise<number> {
    if (!this.d.sendPush) return 0
    const from = new Date(now.getTime() - 2 * 86400000).toISOString().slice(0, 10)
    const to = new Date(now.getTime() + 32 * 86400000).toISOString().slice(0, 10)
    const sources = await this.d.repo.reminderSources(from, to)
    let count = 0
    for (const { agenda: a, bookId, userId } of sources) {
      if (!a.time) continue
      const start = agendaInstant(a.date, a.time, a.timezone).getTime()
      if (start <= now.getTime()) continue
      for (const offset of a.offsets) {
        const due = start - offset * 60000
        if (due > now.getTime() || due < Date.parse(a.createdAt) || now.getTime() - due > 86400000) continue
        count += await this.send(
          { bookId, userId },
          `a:${a.id}:${a.date}:${a.time}:${offset}`,
          {
            title: "Pengingat agenda",
            body: `${a.title} · ${a.date} ${a.time}`,
            tag: `agenda-${a.id}-${offset}`,
            url: `/?buku=${bookId}&agendaTanggal=${a.date}`,
          },
          now,
        )
      }
    }
    for (const { settings, bookId, userId } of await this.d.repo.dailySources()) {
      if (!settings.dailyEnabled) continue
      const date = agendaLocalDate(now, settings.timezone)
      if (now.getTime() < agendaInstant(date, settings.dailyTime, settings.timezone).getTime()) continue
      const items = sources
        .filter((s) => s.bookId === bookId && s.userId === userId && s.agenda.date === date)
        .map((s) => s.agenda)
      if (!items.length) continue
      count += await this.send(
        { bookId, userId },
        `d:${bookId}:${userId}:${date}`,
        {
          title: `${items.length} agenda hari ini`,
          body: items
            .map((a) => `${a.time ?? "Sepanjang hari"} ${a.title}`)
            .join(" · ")
            .slice(0, 800),
          tag: `agenda-daily-${bookId}-${date}`,
          url: `/?buku=${bookId}&agendaTanggal=${date}`,
        },
        now,
      )
    }
    if (now.getTime() - this.prunedAt >= 86400000) {
      await this.d.repo.prune(new Date(now.getTime() - 35 * 86400000))
      this.prunedAt = now.getTime()
    }
    return count
  }
}
