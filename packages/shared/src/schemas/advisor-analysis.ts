import { z } from "zod"
import type { Plan } from "./plan"
import type { PlannedItem } from "./planned"
import type { Wallet } from "./wallet"

const amount = z.string().regex(/^\d{1,15}$/)
export const spendingScenarioSchema = z
  .object({
    remainingBudget: amount,
    dailyLow: amount,
    dailyHigh: amount,
    days: z.number().int().min(0).max(366),
    proposedSpend: amount.default("0"),
  })
  .strict()
  .refine((v) => BigInt(v.dailyHigh) >= BigInt(v.dailyLow), {
    path: ["dailyHigh"],
    message: "Batas atas harus minimal sama dengan batas bawah",
  })
export const advisorAnalysisQuerySchema = z.object({ scenario: spendingScenarioSchema.optional() }).strict()
export type AdvisorAnalysisQuery = z.infer<typeof advisorAnalysisQuerySchema>
export type SpendingScenario = z.infer<typeof spendingScenarioSchema>
export type DailyExpense = { date: string; categoryId: string | null; amount: string }
export type FinancialAnalysisInput = {
  today: string
  wallets: Wallet[]
  plan: Plan
  categories: { id: string; name: string }[]
  expenses: DailyExpense[]
  planned: PlannedItem[]
}
