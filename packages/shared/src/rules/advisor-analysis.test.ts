import { describe, expect, test } from "bun:test"
import type { FinancialAnalysisInput } from "../schemas/advisor-analysis"
import { spendingScenarioSchema } from "../schemas/advisor-analysis"
import type { PlannedItem } from "../schemas/planned"
import { financialAnalysis, spendingScenario } from "./advisor-analysis"

function input(): FinancialAnalysisInput {
  return {
    today: "2026-11-27",
    wallets: [
      {
        id: "bank",
        name: "Bank",
        type: "bank",
        icon: "bank",
        openingBalance: "0",
        creditLimit: null,
        balance: "300000",
        limitUsageBp: null,
        nonOperational: false,
        operational: false,
        archivedAt: null,
      },
    ],
    plan: {
      month: "2026-11",
      version: 1,
      spendingCap: null,
      defaultWalletId: null,
      method: "custom",
      incomes: [],
      allocations: [
        {
          kind: "expense",
          categoryId: "food",
          investmentTypeId: null,
          mode: "amount",
          amount: "1000000",
          percentBp: 0,
          carriedOver: "0",
        },
      ],
      recordedIncome: "0",
      spentByCategory: { food: "700000" },
      updatedByName: null,
      updatedAt: null,
    },
    categories: [{ id: "food", name: "Makan" }],
    expenses: [],
    planned: [],
  }
}
function bill(date: string, amount = "400000"): PlannedItem {
  return {
    sourceType: "subscription",
    sourceId: date,
    period: date.slice(0, 7),
    name: "Tagihan",
    amount,
    dueDate: date,
    walletId: "bank",
    categoryId: null,
    status: "pending",
    transactionId: null,
  }
}
describe("skenario advice PB-11", () => {
  test("tiga hari makan 70–100 ribu dengan sisa 300 ribu cukup, bukan defisit", () => {
    expect(
      spendingScenario({
        remainingBudget: "300000",
        dailyLow: "70000",
        dailyHigh: "100000",
        days: 3,
        proposedSpend: "0",
      }),
    ).toMatchObject({
      assessment: "covered_for_this_budget_only",
      expectedNeed: { low: "210000", high: "300000" },
      remainingAfterNeeds: { low: "0", high: "90000" },
    })
  })
  test("jalan-jalan 300 ribu dari budget makan menghasilkan kekurangan 210–300 ribu tanpa melarang", () => {
    expect(
      spendingScenario({
        remainingBudget: "300000",
        dailyLow: "70000",
        dailyHigh: "100000",
        days: 3,
        proposedSpend: "300000",
      }),
    ).toMatchObject({ assessment: "shortfall", budgetAfterSpend: "0", shortfall: { low: "210000", high: "300000" } })
    expect(
      spendingScenario({
        remainingBudget: "300000",
        dailyLow: "70000",
        dailyHigh: "100000",
        days: 3,
        proposedSpend: "100000",
      }).shortfall,
    ).toEqual({ low: "10000", high: "100000" })
  })
  test("input batas terbalik, negatif, dan horizon berlebihan ditolak", () => {
    for (const v of [
      { remainingBudget: "-1", dailyLow: "1", dailyHigh: "2", days: 3 },
      { remainingBudget: "3", dailyLow: "2", dailyHigh: "1", days: 3 },
      { remainingBudget: "3", dailyLow: "1", dailyHigh: "2", days: 367 },
    ])
      expect(spendingScenarioSchema.safeParse(v).success).toBe(false)
  })
  test("bulan kalender bukan asumsi 30 hari/siklus gaji; histori kurang dari 7 hari belum diproyeksikan", () => {
    const v = input()
    v.today = "2028-02-27"
    const a = financialAnalysis(v)
    expect(a.period.daysRemaining).toBe(3)
    expect(a.budgets[0]?.scenario).toBeNull()
    expect(a.freelyAvailableCash).toBeNull()
  })
  test("kredit, RDN dan rekening diarsipkan bukan kas belanja; rencana realized/skipped tidak dihitung ulang", () => {
    const v = input(),
      w = v.wallets[0]!
    v.wallets.push(
      { ...w, id: "credit", type: "credit_card", balance: "1000000" },
      { ...w, id: "rdn", type: "rdn", balance: "1000000" },
      { ...w, id: "archived", archivedAt: "2026-01-01", balance: "1000000" },
    )
    v.planned = [
      { ...bill("2026-11-28"), status: "realized" },
      { ...bill("2026-11-29"), status: "skipped" },
    ]
    expect(financialAnalysis(v)).toMatchObject({ recordedLiquidCash: "300000", importantWarning: null })
  })
  test("proyeksi urutan tanggal mendeteksi kekurangan sebelum gaji, meski total akhir positif", () => {
    const v = input()
    v.planned = [bill("2026-11-28"), { ...bill("2026-12-01", "1000000"), sourceType: "income" }]
    const a = financialAnalysis(v)
    expect(a.cashForecast[0]?.withExpectedIncome).toBe("900000")
    expect(a.importantWarning).toMatchObject({ date: "2026-11-28", shortfall: "100000" })
  })
  test("pemasukan di hari yang sama belum pasti datang sebelum tagihan; yang datang sebelumnya diperhitungkan", () => {
    const v = input()
    v.planned = [bill("2026-11-28"), { ...bill("2026-11-28", "500000"), sourceType: "income" }]
    expect(financialAnalysis(v).importantWarning).not.toBeNull()
    v.planned[1]!.dueDate = "2026-11-27"
    expect(financialAnalysis(v).importantWarning).toBeNull()
  })
})
