import { advisorActions, advisorFiles, advisorTurns, type Executor, users } from "@vynance/db"
import { type AdvisorSettings, advisorSettingsSchema } from "@vynance/shared"
import { and, desc, eq, inArray } from "drizzle-orm"

/** Persetujuan AI per pengguna (PB-11). Tabel users difilter userId. */
export class AdvisorRepository {
  constructor(private readonly db: Executor) {}

  private owner(ctx: { bookId: string; userId: string }) {
    return and(eq(advisorTurns.bookId, ctx.bookId), eq(advisorTurns.userId, ctx.userId))
  }
  async history(ctx: { bookId: string; userId: string }) {
    const turns = await this.db
      .select()
      .from(advisorTurns)
      .where(this.owner(ctx))
      .orderBy(desc(advisorTurns.createdAt), desc(advisorTurns.id))
      .limit(50)
    const files = await this.db
      .select({ id: advisorFiles.id, name: advisorFiles.name, mime: advisorFiles.mime, size: advisorFiles.size })
      .from(advisorFiles)
      .where(and(eq(advisorFiles.bookId, ctx.bookId), eq(advisorFiles.userId, ctx.userId)))
    const actions = turns.length
      ? await this.db
          .select()
          .from(advisorActions)
          .where(
            and(
              eq(advisorActions.bookId, ctx.bookId),
              eq(advisorActions.userId, ctx.userId),
              inArray(
                advisorActions.turnId,
                turns.map((t) => t.id),
              ),
            ),
          )
      : []
    return turns.reverse().map((t) => ({
      ...t,
      attachments: t.attachments.map((a) => a.name),
      files: t.attachments.map((a) => {
        const file = files.find((f) => f.id === a.fileId)
        return { ...a, mime: file?.mime ?? null, size: file?.size ?? null }
      }),
      createdAt: t.createdAt.toISOString(),
      actions: actions
        .filter((a) => a.turnId === t.id)
        .map((a) => ({ id: a.id, name: a.name, title: a.title, details: a.details, status: a.status, error: a.error })),
    }))
  }
  async conversation(ctx: { bookId: string; userId: string }) {
    return (
      await this.db
        .select()
        .from(advisorTurns)
        .where(this.owner(ctx))
        .orderBy(desc(advisorTurns.createdAt), desc(advisorTurns.id))
        .limit(12)
    ).reverse()
  }
  async storeFile(row: typeof advisorFiles.$inferInsert) {
    await this.db.insert(advisorFiles).values(row)
  }
  async file(ctx: { bookId: string; userId: string }, id: string) {
    const [file] = await this.db
      .select()
      .from(advisorFiles)
      .where(and(eq(advisorFiles.id, id), eq(advisorFiles.bookId, ctx.bookId), eq(advisorFiles.userId, ctx.userId)))
      .limit(1)
    return file ?? null
  }
  async insertTurn(row: typeof advisorTurns.$inferInsert) {
    await this.db.insert(advisorTurns).values(row)
  }
  async finishTurn(ctx: { bookId: string; userId: string }, id: string, answer: string) {
    await this.db
      .update(advisorTurns)
      .set({ answer })
      .where(and(this.owner(ctx), eq(advisorTurns.id, id)))
  }
  async insertAction(row: typeof advisorActions.$inferInsert) {
    await this.db.insert(advisorActions).values(row)
  }
  async claim(ctx: { bookId: string; userId: string }, id: string) {
    const where = and(
      eq(advisorActions.bookId, ctx.bookId),
      eq(advisorActions.userId, ctx.userId),
      eq(advisorActions.id, id),
    )
    const [result] = await this.db
      .update(advisorActions)
      .set({ status: "running" })
      .where(and(where, eq(advisorActions.status, "pending")))

    if (!result.affectedRows) return null
    const [row] = await this.db.select().from(advisorActions).where(where).limit(1)
    return row ?? null
  }
  async settle(
    ctx: { bookId: string; userId: string },
    id: string,
    status: "done" | "failed" | "cancelled",
    error: string | null = null,
  ) {
    await this.db
      .update(advisorActions)
      .set({ status, error })
      .where(
        and(
          eq(advisorActions.id, id),
          eq(advisorActions.bookId, ctx.bookId),
          eq(advisorActions.userId, ctx.userId),
          eq(advisorActions.status, status === "cancelled" ? "pending" : "running"),
        ),
      )
  }
  async clear(ctx: { bookId: string; userId: string }) {
    await this.db.delete(advisorTurns).where(this.owner(ctx))
    await this.db
      .delete(advisorFiles)
      .where(and(eq(advisorFiles.bookId, ctx.bookId), eq(advisorFiles.userId, ctx.userId)))
  }
  async settings(userId: string): Promise<AdvisorSettings> {
    const [row] = await this.db
      .select({ instructions: users.aiInstructions, executionMode: users.aiExecutionMode })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
    return advisorSettingsSchema.parse({
      instructions: row?.instructions ?? "",
      executionMode: row?.executionMode ?? "confirm",
    })
  }
  async saveSettings(userId: string, settings: AdvisorSettings) {
    await this.db
      .update(users)
      .set({ aiInstructions: settings.instructions, aiExecutionMode: settings.executionMode })
      .where(eq(users.id, userId))
    return settings
  }
  async consentAt(userId: string): Promise<Date | null> {
    const [row] = await this.db.select({ at: users.aiChatConsentAt }).from(users).where(eq(users.id, userId)).limit(1)
    return row?.at ?? null
  }

  async setConsent(userId: string, at: Date | null): Promise<void> {
    await this.db.update(users).set({ aiConsentAt: at, aiChatConsentAt: at }).where(eq(users.id, userId))
  }
}
