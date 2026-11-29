import { expect, test } from "bun:test"
import { planSchema } from "@vynance/shared"
import { AdvisorAnalysisService } from "./advisor-analysis.service"

test("forecast 30 hari dari 31 Januari mencakup Februari dan Maret tanpa mengulang tagihan realized", async () => {
  const months: string[] = []
  const plan = planSchema.parse({
    month: "2027-01",
    version: 0,
    spendingCap: null,
    defaultWalletId: null,
    method: "custom",
    incomes: [],
    allocations: [],
    recordedIncome: "0",
    spentByCategory: {},
    updatedByName: null,
    updatedAt: null,
  })
  const svc = new AdvisorAnalysisService({
    repo: { dailyExpenses: async () => [] },
    wallets: { list: async () => ({ wallets: [], summary: { cash: "0", debt: "0", walletCount: 0, debtCount: 0 } }) },
    plans: { get: async () => plan },
    categories: { list: async () => [] },
    planned: {
      list: async (_ctx, month) => {
        months.push(month)
        return {
          items: [
            {
              sourceType: "subscription",
              sourceId: month,
              period: month,
              name: "Tagihan",
              amount: "100",
              dueDate: `${month}-01`,
              walletId: null,
              categoryId: null,
              status: month === "2027-02" ? "realized" : "pending",
              transactionId: null,
            },
          ],
        }
      },
    },
    now: () => new Date("2027-01-31T10:00:00Z"),
  })
  const result = await svc.get(
    { bookId: "book", userId: "user" },
    {
      scenario: { remainingBudget: "300000", dailyLow: "70000", dailyHigh: "100000", days: 3, proposedSpend: "300000" },
    },
  )
  expect(months).toEqual(["2027-01", "2027-02", "2027-03"])
  expect(result.cashForecast[1]?.pendingBills.map((p) => p.period)).toEqual(["2027-03"])
  expect(result.cashForecast[1]?.withoutExpectedIncome).toBe("-100")
  expect(result.scenario?.shortfall).toEqual({ low: "210000", high: "300000" })
})
