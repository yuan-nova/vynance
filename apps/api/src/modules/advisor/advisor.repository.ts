import {
  advisorActions,
  advisorDialogues,
  advisorFiles,
  advisorTurns,
  type Executor,
  transactions,
  users,
} from "@vynance/db"
import {
  type AdvisorContext,
  type AdvisorDialogue,
  type AdvisorSettings,
  advisorContextSchema,
  advisorDialogueSchema,
  advisorSettingsSchema,
} from "@vynance/shared"
import { and, asc, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm"
import { BusinessError } from "../../lib/errors"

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
  async conversation(ctx: { bookId: string; userId: string }, context: AdvisorContext | null = null) {
    const throughAt = context ? new Date(context.throughAt) : null
    const turns = await this.db
      .select()
      .from(advisorTurns)
      .where(
        and(
          this.owner(ctx),
          context && throughAt
            ? or(
                gt(advisorTurns.createdAt, throughAt),
                and(eq(advisorTurns.createdAt, throughAt), gt(advisorTurns.id, context.throughId)),
              )
            : undefined,
        ),
      )
      .orderBy(asc(advisorTurns.createdAt), asc(advisorTurns.id))
    if (!turns.length) return []
    const actions = await this.db
      .select({
        turnId: advisorActions.turnId,
        name: advisorActions.name,
        status: advisorActions.status,
        details: advisorActions.details,
      })
      .from(advisorActions)
      .where(
        and(
          eq(advisorActions.bookId, ctx.bookId),
          eq(advisorActions.userId, ctx.userId),
          inArray(
            advisorActions.turnId,
            turns.map((turn) => turn.id),
          ),
        ),
      )
    return turns.map((turn) => ({ ...turn, actions: actions.filter((a) => a.turnId === turn.id) }))
  }
  async dialogue(ctx: { bookId: string; userId: string }) {
    await this.db
      .insert(advisorDialogues)
      .values({ ...ctx, state: advisorDialogueSchema.parse({}) })
      .onDuplicateKeyUpdate({ set: { version: sql`${advisorDialogues.version}` } })
    let [row] = await this.db
      .select()
      .from(advisorDialogues)
      .where(and(eq(advisorDialogues.bookId, ctx.bookId), eq(advisorDialogues.userId, ctx.userId)))
    if (!row) throw new BusinessError("CONFLICT")
    // Adopt pre-migration pending drafts once; do not leave their old buttons live alongside a replacement.
    if (row.version === 0 && row.state.stage === "idle") {
      const legacy = await this.db
        .select()
        .from(advisorActions)
        .where(
          and(
            eq(advisorActions.bookId, ctx.bookId),
            eq(advisorActions.userId, ctx.userId),
            eq(advisorActions.status, "pending"),
          ),
        )
        .orderBy(desc(advisorActions.createdAt), desc(advisorActions.id))
        .limit(10)
      const latest = legacy[0]
      if (latest) {
        const group = legacy.filter((action) => action.turnId === latest.turnId)
        const [turn] = await this.db
          .select()
          .from(advisorTurns)
          .where(and(this.owner(ctx), eq(advisorTurns.id, latest.turnId)))
        const adopted = advisorDialogueSchema.parse({
          stage: "ready",
          drafts: group.map(({ name, args }) => ({ name, args, explicitRequest: false })),
          actionIds: group.map(({ id }) => id),
          attachments: turn?.attachments ?? [],
          lastAnswer: turn?.answer ?? "",
        })
        await this.db
          .update(advisorDialogues)
          .set({ state: adopted, version: 1 })
          .where(
            and(
              eq(advisorDialogues.bookId, ctx.bookId),
              eq(advisorDialogues.userId, ctx.userId),
              eq(advisorDialogues.version, 0),
            ),
          )
        const [current] = await this.db
          .select()
          .from(advisorDialogues)
          .where(and(eq(advisorDialogues.bookId, ctx.bookId), eq(advisorDialogues.userId, ctx.userId)))
        if (!current) throw new BusinessError("CONFLICT")
        row = current
      }
    }
    const state = advisorDialogueSchema.parse(row.state)
    const actions = state.actionIds.length
      ? await this.db
          .select()
          .from(advisorActions)
          .where(
            and(
              eq(advisorActions.bookId, ctx.bookId),
              eq(advisorActions.userId, ctx.userId),
              inArray(advisorActions.id, state.actionIds),
            ),
          )
      : []
    return {
      version: row.version,
      state,
      actions,
      context: row.context ? advisorContextSchema.parse(row.context) : null,
      contextVersion: row.contextVersion,
    }
  }
  async saveContext(
    ctx: { bookId: string; userId: string },
    version: number,
    contextVersion: number,
    context: AdvisorContext,
  ) {
    const [result] = await this.db
      .update(advisorDialogues)
      .set({ context, contextVersion: contextVersion + 1 })
      .where(
        and(
          eq(advisorDialogues.bookId, ctx.bookId),
          eq(advisorDialogues.userId, ctx.userId),
          eq(advisorDialogues.version, version),
          eq(advisorDialogues.contextVersion, contextVersion),
        ),
      )
    if (!result.affectedRows) throw new BusinessError("CONFLICT")
  }
  /** Version and action replacement commit together; a stale tab cannot confirm an edited draft. */
  async saveDialogue(
    ctx: { bookId: string; userId: string },
    version: number,
    state: AdvisorDialogue,
    rows: (typeof advisorActions.$inferInsert)[] = [],
    superseded: string[] = [],
  ) {
    if (rows.some((row) => row.bookId !== ctx.bookId || row.userId !== ctx.userId)) throw new BusinessError("CONFLICT")
    await this.db.transaction(async (tx) => {
      const [updated] = await tx
        .update(advisorDialogues)
        .set({ state, version: version + 1 })
        .where(
          and(
            eq(advisorDialogues.bookId, ctx.bookId),
            eq(advisorDialogues.userId, ctx.userId),
            eq(advisorDialogues.version, version),
          ),
        )
      if (!updated.affectedRows) throw new BusinessError("CONFLICT")
      for (const id of superseded) {
        const [cancelled] = await tx
          .update(advisorActions)
          .set({ status: "cancelled" })
          .where(
            and(
              eq(advisorActions.id, id),
              eq(advisorActions.bookId, ctx.bookId),
              eq(advisorActions.userId, ctx.userId),
              eq(advisorActions.status, "pending"),
            ),
          )
        if (!cancelled.affectedRows) throw new BusinessError("CONFLICT")
      }
      if (rows.length) await tx.insert(advisorActions).values(rows)
    })
  }
  async duplicate(ctx: { bookId: string; userId: string }, args: Record<string, unknown>) {
    if (
      (args.type !== "expense" && args.type !== "income") ||
      typeof args.amount !== "string" ||
      !/^\d+$/.test(args.amount) ||
      typeof args.txDate !== "string" ||
      typeof args.walletId !== "string"
    )
      return null
    const [row] = await this.db
      .select({ id: transactions.id })
      .from(transactions)
      .where(
        and(
          eq(transactions.bookId, ctx.bookId),
          eq(transactions.type, args.type),
          eq(transactions.amount, BigInt(args.amount)),
          eq(transactions.txDate, args.txDate),
          eq(transactions.walletId, args.walletId),
          isNull(transactions.deletedAt),
        ),
      )
      .limit(1)
    return row ?? null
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
    await this.db.transaction(async (tx) => {
      await tx
        .update(advisorDialogues)
        .set({
          state: advisorDialogueSchema.parse({}),
          version: sql`${advisorDialogues.version} + 1`,
          context: null,
          contextVersion: sql`${advisorDialogues.contextVersion} + 1`,
        })
        .where(and(eq(advisorDialogues.bookId, ctx.bookId), eq(advisorDialogues.userId, ctx.userId)))
      await tx.delete(advisorTurns).where(this.owner(ctx))
      await tx.delete(advisorFiles).where(and(eq(advisorFiles.bookId, ctx.bookId), eq(advisorFiles.userId, ctx.userId)))
    })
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
