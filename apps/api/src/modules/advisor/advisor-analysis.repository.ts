import { type Executor, transactions } from "@vynance/db"
import type { DailyExpense, ServiceCtx } from "@vynance/shared"
import { and, eq, gte, isNull, lt, sql } from "drizzle-orm"

export class AdvisorAnalysisRepository {
  constructor(private readonly db: Executor) {}
  async dailyExpenses(ctx: ServiceCtx, from: string, until: string): Promise<DailyExpense[]> {
    const rows = await this.db
      .select({
        date: transactions.txDate,
        categoryId: transactions.categoryId,
        amount: sql<string>`cast(sum(${transactions.amount}) as char)`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.bookId, ctx.bookId),
          eq(transactions.type, "expense"),
          eq(transactions.extra, false),
          isNull(transactions.deletedAt),
          gte(transactions.txDate, from),
          lt(transactions.txDate, until),
        ),
      )
      .groupBy(transactions.txDate, transactions.categoryId)
    return rows
  }
}
