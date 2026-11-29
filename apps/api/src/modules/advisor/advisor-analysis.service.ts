import {
  type AdvisorAnalysisQuery,
  dateOnlyOf,
  financialAnalysis,
  monthOfDate,
  type ServiceCtx,
  spendingScenario,
} from "@vynance/shared"
import type { CategoriesService } from "../categories/categories.service"
import type { PlannedService } from "../planned/planned.service"
import type { PlansService } from "../plans/plans.service"
import type { WalletsService } from "../wallets/wallets.service"
import type { AdvisorAnalysisRepository } from "./advisor-analysis.repository"

type Deps = {
  repo: Pick<AdvisorAnalysisRepository, "dailyExpenses">
  wallets: Pick<WalletsService, "list">
  plans: Pick<PlansService, "get">
  planned: Pick<PlannedService, "list">
  categories: Pick<CategoriesService, "list">
  now: () => Date
}
export class AdvisorAnalysisService {
  constructor(private readonly d: Deps) {}
  async get(ctx: ServiceCtx, query: AdvisorAnalysisQuery = {}) {
    const today = dateOnlyOf(this.d.now())
    const historyFrom = new Date(Date.parse(`${today}T00:00:00Z`) - 90 * 86400000).toISOString().slice(0, 10)
    const months = [
      ...new Set(
        Array.from({ length: 30 }, (_, day) =>
          monthOfDate(new Date(Date.parse(`${today}T00:00:00Z`) + day * 86400000).toISOString().slice(0, 10)),
        ),
      ),
    ]
    const [wallets, plan, categories, expenses, schedules] = await Promise.all([
      this.d.wallets.list(ctx),
      this.d.plans.get(ctx, monthOfDate(today)),
      this.d.categories.list(ctx, {}),
      this.d.repo.dailyExpenses(ctx, historyFrom, today),
      Promise.all(months.map((month) => this.d.planned.list(ctx, month))),
    ])
    return {
      ...financialAnalysis({
        today,
        wallets: wallets.wallets,
        plan,
        categories,
        expenses,
        planned: schedules.flatMap((s) => s.items),
      }),
      scenario: query.scenario ? spendingScenario(query.scenario) : null,
    }
  }
}
