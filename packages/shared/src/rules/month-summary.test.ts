import { expect, test } from "bun:test"
import { monthSummary } from "./month-summary"

const item = (
  sourceType: "income" | "subscription",
  amount: string,
  status: "pending" | "realized" | "skipped" = "pending",
  period = "2026-11",
) => ({ sourceType, amount, status, period })

test("rencana yang belum direalisasi ditambahkan ke realisasi", () => {
  expect(monthSummary(1_000n, 400n, [item("income", "500"), item("subscription", "200")], "2026-11")).toEqual({
    plannedExpense: 200n,
    projectedIncome: 1_500n,
    projectedExpense: 600n,
    projectedBalance: 900n,
  })
})

test("rencana terealisasi, dilewati, dan bulan lain tidak dihitung; sisa bisa minus", () => {
  const planned = [
    item("income", "500", "realized"),
    item("subscription", "200", "skipped"),
    item("subscription", "50", "pending", "2026-10"),
  ]
  expect(monthSummary(100n, 300n, planned, "2026-11")).toEqual({
    plannedExpense: 0n,
    projectedIncome: 100n,
    projectedExpense: 300n,
    projectedBalance: -200n,
  })
})
