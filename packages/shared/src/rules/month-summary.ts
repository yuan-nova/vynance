import type { PlannedItem } from "../schemas/planned"

export type MonthSummary = {
  plannedExpense: bigint
  /** Realisasi + rencana yang belum direalisasi. */
  projectedIncome: bigint
  projectedExpense: bigint
  projectedBalance: bigint
}

/** Ringkasan bulan di Transaksi. Hanya rencana bulan itu yang belum direalisasi yang ikut (BR-60, BR-64). */
export function monthSummary(
  income: bigint,
  expense: bigint,
  planned: readonly Pick<PlannedItem, "sourceType" | "period" | "amount" | "status">[],
  month: string,
): MonthSummary {
  let plannedIncome = 0n
  let plannedExpense = 0n
  for (const p of planned) {
    if (p.status !== "pending" || p.period !== month) continue
    if (p.sourceType === "income") plannedIncome += BigInt(p.amount)
    else plannedExpense += BigInt(p.amount)
  }
  const projectedIncome = income + plannedIncome
  const projectedExpense = expense + plannedExpense
  return {
    plannedExpense,
    projectedIncome,
    projectedExpense,
    projectedBalance: projectedIncome - projectedExpense,
  }
}
