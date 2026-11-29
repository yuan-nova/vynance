import {
  agendaDevices,
  bookMembers,
  bookSettings,
  books,
  type Executor,
  notificationDeliveries,
  notifications,
} from "@vynance/db"
import { and, asc, eq, gte, inArray, isNull, lt, lte, or, sql } from "drizzle-orm"

// Worker-only cross-book queue. The joins recheck both membership and the book's notification switch.
export class FinancialPushRepository {
  constructor(private readonly db: Executor) {}
  async pending(now: Date, limit = 30) {
    return this.db
      .select({
        notificationId: notifications.id,
        deviceId: agendaDevices.id,
        bookId: notifications.bookId,
        userId: notifications.userId,
        subscription: agendaDevices.subscription,
      })
      .from(notifications)
      .innerJoin(books, and(eq(books.id, notifications.bookId), isNull(books.deletedAt)))
      .innerJoin(
        bookSettings,
        and(eq(bookSettings.bookId, notifications.bookId), eq(bookSettings.budgetAlertEnabled, true)),
      )
      .innerJoin(
        bookMembers,
        and(
          eq(bookMembers.bookId, notifications.bookId),
          eq(bookMembers.userId, notifications.userId),
          isNull(bookMembers.leftAt),
          isNull(bookMembers.deletedAt),
        ),
      )
      .innerJoin(
        agendaDevices,
        and(eq(agendaDevices.userId, notifications.userId), lte(agendaDevices.createdAt, notifications.createdAt)),
      )
      .leftJoin(
        notificationDeliveries,
        and(
          eq(notificationDeliveries.notificationId, notifications.id),
          eq(notificationDeliveries.deviceId, agendaDevices.id),
        ),
      )
      .where(
        and(
          gte(notifications.createdAt, new Date(now.getTime() - 86400000)),
          isNull(notifications.readAt),
          inArray(notifications.kind, ["budget_alert", "cashflow_risk"]),
          sql`coalesce(json_unquote(json_extract(${notifications.data}, '$.resolved')),'false')<>'true'`,
          or(
            isNull(notificationDeliveries.notificationId),
            and(
              isNull(notificationDeliveries.sentAt),
              lt(notificationDeliveries.attempts, 5),
              lte(notificationDeliveries.leaseUntil, now),
            ),
          ),
        ),
      )
      .orderBy(asc(notifications.createdAt))
      .limit(limit)
  }
  async claim(row: { notificationId: string; deviceId: string; bookId: string; userId: string }, now: Date) {
    await this.db
      .insert(notificationDeliveries)
      .ignore()
      .values({ ...row, leaseUntil: new Date(0) })
    const [updated] = await this.db
      .update(notificationDeliveries)
      .set({ attempts: sql`${notificationDeliveries.attempts}+1`, leaseUntil: new Date(now.getTime() + 120000) })
      .where(
        and(
          eq(notificationDeliveries.notificationId, row.notificationId),
          eq(notificationDeliveries.deviceId, row.deviceId),
          eq(notificationDeliveries.bookId, row.bookId),
          eq(notificationDeliveries.userId, row.userId),
          isNull(notificationDeliveries.sentAt),
          lt(notificationDeliveries.attempts, 5),
          lte(notificationDeliveries.leaseUntil, now),
        ),
      )
    return updated.affectedRows === 1
  }
  async delivered(notificationId: string, deviceId: string, now: Date) {
    await this.db
      .update(notificationDeliveries)
      .set({ sentAt: now })
      .where(
        and(eq(notificationDeliveries.notificationId, notificationId), eq(notificationDeliveries.deviceId, deviceId)),
      )
  }
  async removeDevice(id: string, userId: string) {
    await this.db.delete(agendaDevices).where(and(eq(agendaDevices.id, id), eq(agendaDevices.userId, userId)))
  }
  async activeBooks(after: string, limit = 50) {
    return this.db
      .select({ bookId: books.id, userId: sql<string>`min(${bookMembers.userId})` })
      .from(books)
      .innerJoin(bookSettings, and(eq(bookSettings.bookId, books.id), eq(bookSettings.budgetAlertEnabled, true)))
      .innerJoin(
        bookMembers,
        and(eq(bookMembers.bookId, books.id), isNull(bookMembers.leftAt), isNull(bookMembers.deletedAt)),
      )
      .where(and(isNull(books.deletedAt), sql`${books.id}>${after}`))
      .groupBy(books.id)
      .orderBy(asc(books.id))
      .limit(limit)
  }
}
