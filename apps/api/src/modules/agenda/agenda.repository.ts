import {
  agendaDeliveries,
  agendaDevices,
  agendaPreferences,
  agendas,
  bookMembers,
  books,
  type Executor,
  users,
} from "@vynance/db"
import {
  type Agenda,
  type AgendaBulkInput,
  type AgendaPushSubscription,
  type AgendaSettings,
  agendaSchema,
  type ServiceCtx,
} from "@vynance/shared"
import { and, asc, eq, gte, inArray, isNull, lt, lte } from "drizzle-orm"

export class AgendaRepository {
  constructor(private readonly db: Executor) {}
  private owner(ctx: ServiceCtx, includeDeleted = false) {
    return and(
      eq(agendas.bookId, ctx.bookId),
      eq(agendas.userId, ctx.userId),
      includeDeleted ? undefined : isNull(agendas.deletedAt),
    )
  }
  async findMany(ctx: ServiceCtx, ids: string[], includeDeleted = false): Promise<Agenda[]> {
    return (
      await this.db
        .select()
        .from(agendas)
        .where(and(this.owner(ctx, includeDeleted), inArray(agendas.id, ids)))
    ).map((row) => this.map(row))
  }
  async bulk(ctx: ServiceCtx, input: AgendaBulkInput, now: Date): Promise<void> {
    const values =
      input.action === "delete"
        ? { deletedAt: now }
        : input.action === "restore"
          ? { deletedAt: null }
          : input.action === "complete"
            ? { completed: true, cancelled: false }
            : input.action === "cancel"
              ? { completed: false, cancelled: true }
              : { completed: false, cancelled: false }
    await this.db
      .update(agendas)
      .set({ ...values, updatedAt: now })
      .where(and(this.owner(ctx, input.action === "restore"), inArray(agendas.id, input.ids)))
  }
  private map(row: typeof agendas.$inferSelect): Agenda {
    const { bookId: _bookId, userId: _userId, deletedAt: _deletedAt, ...data } = row
    return agendaSchema.parse({
      ...data,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    })
  }
  async list(ctx: ServiceCtx, from: string, to: string): Promise<Agenda[]> {
    return (
      await this.db
        .select()
        .from(agendas)
        .where(and(this.owner(ctx), gte(agendas.date, from), lte(agendas.date, to)))
        .orderBy(asc(agendas.date), asc(agendas.time), asc(agendas.id))
    ).map((row) => this.map(row))
  }
  async find(ctx: ServiceCtx, id: string): Promise<Agenda | null> {
    const [r] = await this.db
      .select()
      .from(agendas)
      .where(and(this.owner(ctx), eq(agendas.id, id)))
      .limit(1)
    return r ? this.map(r) : null
  }
  async insert(ctx: ServiceCtx, v: Agenda): Promise<void> {
    await this.db.insert(agendas).values({
      ...v,
      bookId: ctx.bookId,
      userId: ctx.userId,
      createdAt: new Date(v.createdAt),
      updatedAt: new Date(v.updatedAt),
    })
  }
  async replace(ctx: ServiceCtx, v: Agenda): Promise<void> {
    const { id, createdAt, ...input } = v
    await this.db
      .update(agendas)
      .set({ ...input, updatedAt: new Date(v.updatedAt) })
      .where(and(this.owner(ctx), eq(agendas.id, id)))
  }
  async remove(ctx: ServiceCtx, id: string, at: Date): Promise<void> {
    await this.db
      .update(agendas)
      .set({ deletedAt: at })
      .where(and(this.owner(ctx), eq(agendas.id, id)))
  }
  async restore(ctx: ServiceCtx, id: string): Promise<boolean> {
    const [r] = await this.db
      .update(agendas)
      .set({ deletedAt: null })
      .where(and(eq(agendas.id, id), eq(agendas.bookId, ctx.bookId), eq(agendas.userId, ctx.userId)))
    return r.affectedRows > 0
  }
  async settings(ctx: ServiceCtx): Promise<AgendaSettings | null> {
    const [r] = await this.db
      .select()
      .from(agendaPreferences)
      .where(and(eq(agendaPreferences.bookId, ctx.bookId), eq(agendaPreferences.userId, ctx.userId)))
      .limit(1)
    return r?.settings ?? null
  }
  async saveSettings(ctx: ServiceCtx, id: string, settings: AgendaSettings): Promise<void> {
    await this.db
      .insert(agendaPreferences)
      .values({ id, bookId: ctx.bookId, userId: ctx.userId, settings })
      .onDuplicateKeyUpdate({ set: { settings } })
  }
  async ensureSettings(ctx: ServiceCtx, id: string, settings: AgendaSettings): Promise<void> {
    await this.db.insert(agendaPreferences).ignore().values({ id, bookId: ctx.bookId, userId: ctx.userId, settings })
  }
  async subscribe(
    userId: string,
    id: string,
    endpointHash: string,
    subscription: AgendaPushSubscription,
  ): Promise<void> {
    await this.db
      .insert(agendaDevices)
      .values({ id, userId, endpointHash, subscription })
      .onDuplicateKeyUpdate({ set: { userId, subscription } })
  }
  async unsubscribe(userId: string, endpointHash: string): Promise<void> {
    await this.db
      .delete(agendaDevices)
      .where(and(eq(agendaDevices.userId, userId), eq(agendaDevices.endpointHash, endpointHash)))
  }
  async devices(userId: string) {
    return (
      await this.db
        .select({ device: agendaDevices, privacyMode: users.privacyMode })
        .from(agendaDevices)
        .innerJoin(users, eq(users.id, agendaDevices.userId))
        .where(eq(agendaDevices.userId, userId))
    ).map(({ device: r, privacyMode }) => ({
      ...r.subscription,
      id: r.id,
      userId: r.userId,
      privacyMode,
    }))
  }
  async hasDevice(userId: string, endpointHash: string): Promise<boolean> {
    const [r] = await this.db
      .select({ id: agendaDevices.id })
      .from(agendaDevices)
      .where(and(eq(agendaDevices.userId, userId), eq(agendaDevices.endpointHash, endpointHash)))
      .limit(1)
    return !!r
  }
  async removeDevice(id: string): Promise<void> {
    await this.db.delete(agendaDevices).where(eq(agendaDevices.id, id))
  }
  async reminderSources(from: string, to: string) {
    const rows = await this.db
      .select({ agenda: agendas })
      .from(agendas)
      .innerJoin(books, and(eq(books.id, agendas.bookId), isNull(books.deletedAt)))
      .innerJoin(
        bookMembers,
        and(
          eq(bookMembers.bookId, agendas.bookId),
          eq(bookMembers.userId, agendas.userId),
          isNull(bookMembers.leftAt),
          isNull(bookMembers.deletedAt),
        ),
      )
      .where(
        and(
          isNull(agendas.deletedAt),
          eq(agendas.completed, false),
          eq(agendas.cancelled, false),
          gte(agendas.date, from),
          lte(agendas.date, to),
        ),
      )
    return rows.map(({ agenda }) => ({ agenda: this.map(agenda), bookId: agenda.bookId, userId: agenda.userId }))
  }
  async dailySources() {
    return this.db
      .select({
        settings: agendaPreferences.settings,
        bookId: agendaPreferences.bookId,
        userId: agendaPreferences.userId,
      })
      .from(agendaPreferences)
      .innerJoin(books, and(eq(books.id, agendaPreferences.bookId), isNull(books.deletedAt)))
      .innerJoin(
        bookMembers,
        and(
          eq(bookMembers.bookId, agendaPreferences.bookId),
          eq(bookMembers.userId, agendaPreferences.userId),
          isNull(bookMembers.leftAt),
          isNull(bookMembers.deletedAt),
        ),
      )
  }
  async claim(key: string, ctx: ServiceCtx, now: Date): Promise<boolean> {
    // The first insert starts with an expired lease; one worker wins the conditional update.
    await this.db
      .insert(agendaDeliveries)
      .ignore()
      .values({ key, bookId: ctx.bookId, userId: ctx.userId, leaseUntil: new Date(0) })
    const [r] = await this.db
      .update(agendaDeliveries)
      .set({ leaseUntil: new Date(now.getTime() + 120000) })
      .where(and(eq(agendaDeliveries.key, key), isNull(agendaDeliveries.sentAt), lte(agendaDeliveries.leaseUntil, now)))
    return r.affectedRows === 1
  }
  async delivered(key: string, at: Date): Promise<void> {
    await this.db.update(agendaDeliveries).set({ sentAt: at }).where(eq(agendaDeliveries.key, key))
  }
  async prune(before: Date): Promise<void> {
    await this.db.delete(agendaDeliveries).where(lt(agendaDeliveries.leaseUntil, before))
  }
}
