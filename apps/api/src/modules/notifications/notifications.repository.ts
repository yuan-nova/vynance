import {
  bookMembers,
  bookSettings,
  budgetAlerts,
  type Executor,
  notificationDeliveries,
  notifications,
} from "@vynance/db"
import { and, count, desc, eq, gte, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm"

// Notifikasi per anggota (PB-12 langkah 6). Semua query difilter bookId (+ userId untuk milik pengguna).
export class NotificationsRepository {
  constructor(private readonly db: Executor) {}

  /** Klaim satu peringatan (UNIQUE). false = sudah pernah dikirim untuk kategori/bulan/ambang ini. */
  async claimAlert(v: { id: string; bookId: string; categoryId: string; month: string; thresholdBp: number }) {
    try {
      await this.db.insert(budgetAlerts).values(v)
      return true
    } catch (e: unknown) {
      const cause = e instanceof Error && "cause" in e ? e.cause : e
      if (cause instanceof Error && "errno" in cause && cause.errno === 1062) return false
      throw e
    }
  }

  async activeMemberIds(bookId: string): Promise<string[]> {
    const rows = await this.db
      .select({ userId: bookMembers.userId })
      .from(bookMembers)
      .where(and(eq(bookMembers.bookId, bookId), isNull(bookMembers.leftAt), isNull(bookMembers.deletedAt)))
    return rows.map((r) => r.userId)
  }

  async insertMany(rows: { id: string; bookId: string; userId: string; kind: string; data: Record<string, string> }[]) {
    if (rows.length) await this.db.insert(notifications).values(rows)
  }

  list(bookId: string, userId: string, limit: number) {
    return this.db
      .select({
        id: notifications.id,
        kind: notifications.kind,
        data: notifications.data,
        readAt: notifications.readAt,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(and(eq(notifications.bookId, bookId), eq(notifications.userId, userId)))
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(limit)
  }

  async unreadCount(bookId: string, userId: string): Promise<number> {
    const [row] = await this.db
      .select({ n: count(notifications.id) })
      .from(notifications)
      .where(and(eq(notifications.bookId, bookId), eq(notifications.userId, userId), isNull(notifications.readAt)))
    return Number(row?.n ?? 0)
  }

  async markAllRead(bookId: string, userId: string, at: Date): Promise<void> {
    await this.db
      .update(notifications)
      .set({ readAt: at })
      .where(and(eq(notifications.bookId, bookId), eq(notifications.userId, userId), isNull(notifications.readAt)))
  }

  async alertsEnabled(bookId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ on: bookSettings.budgetAlertEnabled })
      .from(bookSettings)
      .where(eq(bookSettings.bookId, bookId))
      .limit(1)
    return row?.on ?? true
  }

  async setAlertsEnabled(bookId: string, on: boolean): Promise<void> {
    await this.db.update(bookSettings).set({ budgetAlertEnabled: on }).where(eq(bookSettings.bookId, bookId))
  }
  async financialWarning(
    bookId: string,
    key: string,
    data: Record<string, string>,
    ids: () => string,
    now = new Date(),
  ) {
    const members = await this.activeMemberIds(bookId)
    if (!members.length) return
    await this.db.transaction(async (tx) => {
      const revived = await tx
        .select({ id: notifications.id })
        .from(notifications)
        .where(
          and(
            eq(notifications.bookId, bookId),
            eq(notifications.dedupeKey, key),
            inArray(notifications.userId, members),
            sql`json_unquote(json_extract(${notifications.data}, '$.resolved'))='true'`,
          ),
        )
        .for("update")
      if (revived.length) {
        const revivedIds = revived.map((r) => r.id)
        await tx.delete(notificationDeliveries).where(inArray(notificationDeliveries.notificationId, revivedIds))
        await tx
          .update(notifications)
          .set({ data, readAt: null, advisorShownAt: null, createdAt: now })
          .where(inArray(notifications.id, revivedIds))
      }
    })
    await this.db
      .insert(notifications)
      .ignore()
      .values(
        members.map((userId) => ({
          id: ids(),
          bookId,
          userId,
          kind: "cashflow_risk",
          dedupeKey: key,
          data,
          createdAt: now,
        })),
      )
  }
  async resolveFinancialWarnings(bookId: string, activeKey: string | null, now: Date) {
    await this.db
      .update(notifications)
      .set({ data: sql`json_set(${notifications.data}, '$.resolved', 'true')`, advisorShownAt: now })
      .where(
        and(
          eq(notifications.bookId, bookId),
          eq(notifications.kind, "cashflow_risk"),
          activeKey ? ne(notifications.dedupeKey, activeKey) : undefined,
          sql`coalesce(json_unquote(json_extract(${notifications.data}, '$.resolved')),'false')<>'true'`,
        ),
      )
  }
  async takeAdvisorWarning(bookId: string, userId: string, now: Date) {
    if (!(await this.alertsEnabled(bookId))) return null
    const candidates = await this.db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.bookId, bookId),
          eq(notifications.userId, userId),
          inArray(notifications.kind, ["budget_alert", "cashflow_risk"]),
          isNull(notifications.readAt),
          isNull(notifications.advisorShownAt),
          gte(notifications.createdAt, new Date(now.getTime() - 86400000)),
        ),
      )
      .orderBy(desc(notifications.createdAt))
      .limit(20)
    const rank = (r: { kind: string; data: Record<string, string> }) =>
      r.kind === "cashflow_risk" ? (r.data.severity === "urgent" ? 4 : 3) : r.data.threshold === "10000" ? 2 : 1
    const row = candidates.sort((a, b) => rank(b) - rank(a))[0]
    if (!row) return null
    const shown = await this.db
      .select({ kind: notifications.kind, data: notifications.data })
      .from(notifications)
      .where(
        and(
          eq(notifications.bookId, bookId),
          eq(notifications.userId, userId),
          isNotNull(notifications.advisorShownAt),
          gte(notifications.advisorShownAt, new Date(now.getTime() - 12 * 3600000)),
        ),
      )
    if (shown.some((r) => r.data.resolved !== "true" && rank(r) >= rank(row))) return null
    const [updated] = await this.db
      .update(notifications)
      .set({ advisorShownAt: now })
      .where(
        and(
          eq(notifications.id, row.id),
          eq(notifications.bookId, bookId),
          eq(notifications.userId, userId),
          isNull(notifications.advisorShownAt),
        ),
      )
    return updated.affectedRows ? row : null
  }
}
