import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { agendas, bookMembers, books, users } from "@vynance/db"
import { type Agenda, type AgendaPushPayload, DEFAULT_AGENDA_SETTINGS, type ServiceCtx } from "@vynance/shared"
import { and, eq } from "drizzle-orm"
import {
  cleanupUsers,
  createTestBook,
  createTestUser,
  dataOf,
  jsonRequest,
  testBooksService,
  testDb,
} from "../../db/test-fixtures"
import { UnitOfWork } from "../../db/unit-of-work"
import { newId } from "../../lib/id"
import { testApp } from "../../testing/test-app"
import { createAdvisorActions } from "../advisor/advisor-actions"
import { AgendaRepository } from "./agenda.repository"
import { AgendaService } from "./agenda.service"

const U = newId(),
  V = newId()
let ctx: ServiceCtx, other: ServiceCtx
let now = new Date("2026-12-01T00:00:00Z"),
  fail = false,
  expired = false
const sent: AgendaPushPayload[] = []
const repo = new AgendaRepository(testDb)
const svc = new AgendaService({
  uow: new UnitOfWork(testDb, (exec) => ({ agenda: new AgendaRepository(exec) })),
  repo,
  newId,
  now: () => now,
  publicKey: "test",
  hash: (v) => createHash("sha256").update(v).digest("hex"),
  sendPush: async (_s, payload) => {
    if (fail) throw new Error("provider down")
    if (expired) return "expired"
    sent.push(payload)
    return "sent"
  },
})
const app = (u: string | null) => testApp(u, { booksService: testBooksService, agendaService: svc })
const url = (p = "") => `/api/v1/books/${ctx.bookId}/agenda${p}`
const input = {
  title: "Bayar utang ke Budi",
  note: "Rp500.000",
  date: "2026-12-01",
  time: "09:00",
  kind: "debt" as const,
}
const subscription = {
  endpoint: "https://fcm.googleapis.com/fcm/send/agenda-test",
  keys: { p256dh: "A".repeat(87), auth: "A".repeat(22) },
}
describe("Agenda persistence, ownership and reminders", () => {
  beforeAll(async () => {
    await cleanupUsers([U, V])
    await createTestUser(U, `agenda-${U}@test.invalid`)
    await createTestUser(V, `agenda-${V}@test.invalid`)
    ctx = { userId: U, bookId: await createTestBook(U) }
    other = { userId: V, bookId: await createTestBook(V) }
  })
  afterAll(() => cleanupUsers([U, V]))
  test("route validates input, uses defaults, isolates another member and supports undo", async () => {
    expect((await app(null).request(`${url()}?from=2026-12-01&to=2026-12-01`)).status).toBe(401)
    expect((await app(V).request(`${url()}?from=2026-12-01&to=2026-12-01`)).status).toBe(404)
    expect((await app(U).request(url(), jsonRequest("POST", { ...input, time: "25:00" }))).status).toBe(422)
    const r = await app(U).request(url(), jsonRequest("POST", input))
    expect(r.status).toBe(201)
    const agenda = await dataOf<Agenda>(r)
    expect(agenda.offsets).toEqual([60, 30, 5])
    expect(agenda.timezone).toBe("Asia/Jakarta")
    await svc.saveSettings(ctx, { ...DEFAULT_AGENDA_SETTINGS, offsets: [120] })
    expect((await repo.find(ctx, agenda.id))?.offsets).toEqual([60, 30, 5])
    expect((await svc.create(ctx, { ...input, title: "Lainnya", offsets: [] })).offsets).toEqual([])
    expect((await svc.create(ctx, { ...input, title: "Default baru" })).offsets).toEqual([120])
    await testDb.insert(bookMembers).values({ id: newId(), bookId: ctx.bookId, userId: V, createdBy: U })
    expect((await svc.list({ bookId: ctx.bookId, userId: V }, input.date, input.date)).items).toHaveLength(0)
    expect((await app(V).request(`${url()}/${agenda.id}`, jsonRequest("PATCH", { title: "Curi" }))).status).toBe(404)
    await svc.remove(ctx, agenda.id)
    expect(await repo.find(ctx, agenda.id)).toBeNull()
    await svc.restore(ctx, agenda.id)
    expect(await repo.find(ctx, agenda.id)).not.toBeNull()
    for (const a of (await svc.list(ctx, input.date, input.date)).items) await svc.remove(ctx, a.id)
  })
  test("three timed reminders, daily digest, retries, dedup and completed/deleted exclusion", async () => {
    now = new Date("2026-12-01T00:00:00Z")
    sent.length = 0
    await svc.saveSettings(ctx, { ...DEFAULT_AGENDA_SETTINGS, offsets: [60, 30, 5] })
    const a = await svc.create(ctx, input)
    const done = await svc.create(ctx, { ...input, title: "Sudah selesai" })
    await svc.update(ctx, done.id, { completed: true })
    const removed = await svc.create(ctx, { ...input, title: "Dihapus" })
    await svc.remove(ctx, removed.id)
    await svc.subscribe(ctx, subscription)
    expect((await svc.pushStatus(ctx, subscription)).enabled).toBe(true)
    expect((await svc.pushStatus(other, subscription)).enabled).toBe(false)
    expect(await svc.remind(now)).toBe(1)
    expect(sent[0]?.title).toBe("1 agenda hari ini")
    expect(await svc.remind(now)).toBe(0)
    now = new Date("2026-12-01T01:00:00Z")
    fail = true
    expect(await svc.remind(now)).toBe(0)
    fail = false
    now = new Date("2026-12-01T01:02:01Z")
    expect(await svc.remind(now)).toBe(1)
    expect(await svc.remind(now)).toBe(0)
    await svc.update(ctx, a.id, { note: "Ubah catatan" })
    expect(await svc.remind(now)).toBe(0)
    now = new Date("2026-12-01T01:30:00Z")
    expect(await svc.remind(now)).toBe(1)
    now = new Date("2026-12-01T01:55:00Z")
    expect(await svc.remind(now)).toBe(1)
    now = new Date("2026-12-01T02:00:00Z")
    expect(await svc.remind(now)).toBe(0)
    expect(sent).toHaveLength(4)
    await svc.remove(ctx, a.id)
  })
  test("provider expiry removes device; leaving or deleting book excludes its reminders", async () => {
    now = new Date("2026-12-02T00:00:00Z")
    expired = true
    await svc.create(ctx, { ...input, date: "2026-12-02" })
    expect(await svc.remind(now)).toBe(0)
    expect(await repo.devices(U)).toHaveLength(0)
    expired = false
    await svc.subscribe(ctx, subscription)
    await testDb
      .update(bookMembers)
      .set({ leftAt: now })
      .where(and(eq(bookMembers.bookId, ctx.bookId), eq(bookMembers.userId, U)))
    expect((await repo.reminderSources("2026-12-01", "2026-12-31")).filter((s) => s.userId === U)).toHaveLength(0)
    await testDb
      .update(bookMembers)
      .set({ leftAt: null })
      .where(and(eq(bookMembers.bookId, ctx.bookId), eq(bookMembers.userId, U)))
    await testDb.update(books).set({ deletedAt: now }).where(eq(books.id, ctx.bookId))
    expect((await repo.dailySources()).filter((s) => s.userId === U)).toHaveLength(0)
    await testDb.update(books).set({ deletedAt: null }).where(eq(books.id, ctx.bookId))
  })
  test("atomic claims permit one worker and AI actions use same validation and service", async () => {
    const claims = await Promise.all([
      repo.claim("parallel-agenda-test", ctx, now),
      repo.claim("parallel-agenda-test", ctx, now),
    ])
    expect(claims.filter(Boolean)).toHaveLength(1)
    // Other services are unused: exercise the real agenda catalog through its public API.
    const actions = createAdvisorActions({ agendaService: svc } as Parameters<typeof createAdvisorActions>[0])
    const create = actions.definitions.find((a) => a.name === "agenda.create")
    const update = actions.definitions.find((a) => a.name === "agenda.update")
    const read = actions.definitions.find((a) => a.name === "read.agenda")
    expect(create).toBeDefined()
    const a = (await create?.run(ctx, { ...input, date: "2026-12-03" }, "test")) as Agenda
    await update?.run(ctx, { id: a.id, input: { title: "Rapat besok" } }, "edit")
    expect((await repo.find(ctx, a.id))?.title).toBe("Rapat besok")
    expect(await read?.run(ctx, { from: "2026-12-03", to: "2026-12-03" }, "read")).toMatchObject({
      items: [{ id: a.id }],
    })
    expect((await testDb.select().from(agendas).where(eq(agendas.id, a.id)))[0]?.kind).toBe("debt")
  })
  test("privacy mode hides agenda titles and amounts in push payloads", async () => {
    now = new Date("2026-12-04T00:00:00Z")
    await testDb.update(users).set({ privacyMode: true }).where(eq(users.id, U))
    await svc.create(ctx, { ...input, title: "Bayar utang Rp500.000", date: "2026-12-04", time: null })
    const start = sent.length
    expect(await svc.remind(now)).toBe(1)
    expect(sent.slice(start)).toHaveLength(1)
    expect(sent[start]?.body).toBe("Buka Vynance untuk melihat agenda kamu.")
    expect(sent[start]?.url).toBe(`/?buku=${ctx.bookId}&agendaTanggal=2026-12-04`)
    await testDb.update(users).set({ privacyMode: false }).where(eq(users.id, U))
  })
  test("cancel stops reminders, statuses are exclusive, and bulk is atomic and owner scoped", async () => {
    now = new Date("2026-12-10T00:00:00Z")
    const a = await svc.create(ctx, { ...input, date: "2026-12-10" })
    const b = await svc.create(ctx, { ...input, date: "2026-12-10", title: "Kedua" })
    const foreign = await svc.create(
      { bookId: ctx.bookId, userId: V },
      { ...input, date: "2026-12-10", title: "Milik anggota lain" },
    )
    const invalid = await app(U).request(
      url("/bulk"),
      jsonRequest("POST", { ids: [a.id, foreign.id], action: "complete" }),
    )
    expect(invalid.status).toBe(404)
    expect((await repo.find(ctx, a.id))?.completed).toBe(false)
    expect((await app(U).request(url("/bulk"), jsonRequest("POST", { ids: [], action: "delete" }))).status).toBe(422)
    await svc.bulk(ctx, { ids: [a.id, b.id], action: "cancel" })
    expect((await repo.find(ctx, a.id))?.cancelled).toBe(true)
    expect((await repo.reminderSources("2026-12-10", "2026-12-10")).filter((s) => s.userId === U)).toHaveLength(0)
    const complete = await svc.update(ctx, a.id, { completed: true })
    expect(complete.cancelled).toBe(false)
    const cancel = await svc.update(ctx, a.id, { cancelled: true })
    expect(cancel.completed).toBe(false)
    await svc.bulk(ctx, { ids: [a.id, b.id], action: "complete" })
    expect((await repo.find(ctx, b.id))?.cancelled).toBe(false)
    await svc.bulk(ctx, { ids: [a.id, b.id], action: "delete" })
    expect(await repo.find(ctx, a.id)).toBeNull()
    await svc.bulk(ctx, { ids: [a.id, b.id], action: "restore" })
    expect((await repo.find(ctx, a.id))?.completed).toBe(true)
  })
})
