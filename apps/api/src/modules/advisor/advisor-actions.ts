import type { ServiceCtx } from "@vynance/shared"
import * as s from "@vynance/shared"
import { z } from "zod"
import type { AgendaService } from "../agenda/agenda.service"
import type { CategoriesService } from "../categories/categories.service"
import type { EducationService } from "../education/education.service"
import type { GoalsService } from "../goals/goals.service"
import type { IncomesService } from "../incomes/incomes.service"
import type { InvestmentsService } from "../investments/investments.service"
import type { PayslipsService } from "../payslips/payslips.service"
import type { PlannedService } from "../planned/planned.service"
import type { PlansService } from "../plans/plans.service"
import type { SubscriptionsService } from "../subscriptions/subscriptions.service"
import type { TransactionsService } from "../transactions/transactions.service"
import type { WalletsService } from "../wallets/wallets.service"
import type { ZakatService } from "../zakat/zakat.service"
import type { AdvisorAnalysisService } from "./advisor-analysis.service"

type Services = {
  advisorAnalysisService?: AdvisorAnalysisService
  agendaService: AgendaService
  walletsService: WalletsService
  categoriesService: CategoriesService
  transactionsService: TransactionsService
  plansService: PlansService
  incomesService: IncomesService
  subscriptionsService: SubscriptionsService
  goalsService: GoalsService
  investmentsService: InvestmentsService
  plannedService: PlannedService
  payslipsService: PayslipsService
  educationService: EducationService
  zakatService: ZakatService
}
type ChatActionDefinition = {
  name: string
  title: string
  schema: z.ZodType
  run: (ctx: ServiceCtx, args: unknown, key: string) => Promise<unknown>
}
export const jsonSafe = (value: unknown): string =>
  JSON.stringify(value, (_key, v) => (typeof v === "bigint" ? v.toString() : v))
export function createAdvisorActions(d: Services) {
  const actions: ChatActionDefinition[] = []
  function add<T>(
    name: string,
    title: string,
    schema: z.ZodType<T>,
    run: (ctx: ServiceCtx, input: T, key: string) => Promise<unknown>,
  ) {
    actions.push({ name, title, schema, run: (ctx, args, key) => run(ctx, schema.parse(args), key) })
  }
  const id = z.object({ id: s.idSchema }).strict()
  add("agenda.create", "Tambah agenda", s.createAgendaSchema, (ctx, v) => d.agendaService.create(ctx, v))
  add("agenda.update", "Ubah agenda", z.object({ id: s.idSchema, input: s.updateAgendaSchema }).strict(), (ctx, v) =>
    d.agendaService.update(ctx, v.id, v.input),
  )
  add("agenda.remove", "Hapus agenda", id, (ctx, v) => d.agendaService.remove(ctx, v.id))
  add("read.agenda", "Cari agenda pada rentang tanggal", s.agendaQuerySchema, (ctx, v) =>
    d.agendaService.list(ctx, v.from, v.to),
  )
  add("wallets.create", "Tambah rekening", s.createWalletSchema, (ctx, v) => d.walletsService.create(ctx, v))
  add("wallets.update", "Ubah rekening", z.object({ id: s.idSchema, input: s.updateWalletSchema }).strict(), (ctx, v) =>
    d.walletsService.update(ctx, v.id, v.input),
  )
  add("wallets.remove", "Hapus rekening", id, (ctx, v) => d.walletsService.remove(ctx, v.id))
  add("categories.create", "Tambah kategori", s.createCategorySchema, (ctx, v) => d.categoriesService.create(ctx, v))
  add(
    "categories.update",
    "Ubah kategori",
    z.object({ id: s.idSchema, input: s.updateCategorySchema }).strict(),
    (ctx, v) => d.categoriesService.update(ctx, v.id, v.input),
  )
  add("categories.remove", "Hapus kategori", id, (ctx, v) => d.categoriesService.remove(ctx, v.id))
  add("transactions.create", "Tambah transaksi", s.createTransactionSchema, (ctx, v, key) =>
    d.transactionsService.create(ctx, v, key),
  )
  add(
    "transactions.update",
    "Ubah transaksi",
    z.object({ id: s.idSchema, input: s.updateTransactionSchema }).strict(),
    (ctx, v) => d.transactionsService.update(ctx, v.id, v.input),
  )
  add("transactions.remove", "Hapus transaksi", id, (ctx, v) => d.transactionsService.remove(ctx, v.id))
  add("incomes.create", "Tambah sumber penghasilan", s.createIncomeSourceSchema, (ctx, v) =>
    d.incomesService.create(ctx, v),
  )
  add(
    "incomes.update",
    "Ubah sumber penghasilan",
    z.object({ id: s.idSchema, input: s.updateIncomeSourceSchema }).strict(),
    (ctx, v) => d.incomesService.update(ctx, v.id, v.input),
  )
  add("incomes.remove", "Hapus sumber penghasilan", id, (ctx, v) => d.incomesService.remove(ctx, v.id))
  add("subscriptions.create", "Tambah langganan", s.createSubscriptionSchema, (ctx, v) =>
    d.subscriptionsService.create(ctx, v),
  )
  add(
    "subscriptions.update",
    "Ubah langganan",
    z.object({ id: s.idSchema, input: s.updateSubscriptionSchema }).strict(),
    (ctx, v) => d.subscriptionsService.update(ctx, v.id, v.input),
  )
  add("subscriptions.remove", "Hapus langganan", id, (ctx, v) => d.subscriptionsService.remove(ctx, v.id))
  add("goals.create", "Tambah target tabungan", s.createGoalSchema, (ctx, v) => d.goalsService.create(ctx, v))
  add(
    "goals.update",
    "Ubah target tabungan",
    z.object({ id: s.idSchema, input: s.updateGoalSchema }).strict(),
    (ctx, v) => d.goalsService.update(ctx, v.id, v.input),
  )
  add("goals.remove", "Hapus target tabungan", id, (ctx, v) => d.goalsService.remove(ctx, v.id))
  add("transactions.restore", "Pulihkan transaksi", id, (ctx, v) => d.transactionsService.restore(ctx, v.id))
  add(
    "wallets.archive",
    "Arsipkan atau aktifkan rekening",
    z.object({ id: s.idSchema, archived: z.boolean() }).strict(),
    (ctx, v) => d.walletsService.setArchived(ctx, v.id, v.archived),
  )
  add("categories.restore", "Pulihkan kategori", id, (ctx, v) => d.categoriesService.restore(ctx, v.id))
  add(
    "plans.put",
    "Simpan anggaran (mengganti rencana bulan ini)",
    z.object({ month: s.monthSchema, input: s.putPlanSchema }).strict(),
    (ctx, v) => d.plansService.put(ctx, v.month, v.input),
  )
  add("plans.copyPrevious", "Salin anggaran bulan lalu", z.object({ month: s.monthSchema }).strict(), (ctx, v) =>
    d.plansService.copyPrevious(ctx, v.month),
  )
  add("plans.carryOver", "Bawa sisa anggaran bulan lalu", z.object({ month: s.monthSchema }).strict(), (ctx, v) =>
    d.plansService.carryOver(ctx, v.month),
  )
  add("planned.realize", "Realisasi atau lewati rencana", s.realizePlannedSchema, (ctx, v) =>
    d.plannedService.realize(ctx, v),
  )
  add(
    "goals.contribute",
    "Catat setoran target (saldo rekening tidak berubah)",
    z.object({ id: s.idSchema, input: s.createContributionSchema }).strict(),
    (ctx, v) => d.goalsService.contribute(ctx, v.id, v.input),
  )
  add("incomes.setTarget", "Atur target penghasilan pasif", s.updatePassiveTargetSchema, (ctx, v) =>
    d.incomesService.setTarget(ctx, v),
  )
  add("payslips.save", "Simpan slip gaji", s.savePayslipSchema, (ctx, v) => d.payslipsService.save(ctx, v))
  add("payslips.remove", "Hapus slip gaji", id, (ctx, v) => d.payslipsService.remove(ctx, v.id))
  add("education.createChild", "Tambah rencana pendidikan", s.createChildSchema, (ctx, v) =>
    d.educationService.createChild(ctx, v),
  )
  add(
    "education.updateChild",
    "Ubah rencana pendidikan",
    z.object({ id: s.idSchema, input: s.updateChildSchema }).strict(),
    (ctx, v) => d.educationService.updateChild(ctx, v.id, v.input),
  )
  add("education.removeChild", "Hapus rencana pendidikan", id, (ctx, v) => d.educationService.removeChild(ctx, v.id))
  add("education.settings", "Atur asumsi pendidikan", s.updateEducationSettingsSchema, (ctx, v) =>
    d.educationService.updateSettings(ctx, v),
  )
  add("zakat.pay", "Catat pembayaran zakat", s.zakatPaymentSchema, (ctx, v, key) => d.zakatService.pay(ctx, v, key))
  add("zakat.haul", "Atur awal haul zakat", s.zakatHaulSchema, (ctx, v) =>
    d.zakatService.setHaulStart(ctx, v.haulStart),
  )
  add("investments.createType", "Tambah jenis investasi", s.createInvestmentTypeSchema, (ctx, v) =>
    d.investmentsService.createType(ctx, v),
  )
  add(
    "investments.updateType",
    "Ubah jenis investasi",
    z.object({ id: s.idSchema, input: s.updateInvestmentTypeSchema }).strict(),
    (ctx, v) => d.investmentsService.updateType(ctx, v.id, v.input),
  )
  add("investments.removeType", "Hapus jenis investasi", id, (ctx, v) => d.investmentsService.removeType(ctx, v.id))
  add("investments.createAsset", "Tambah aset investasi", s.createAssetSchema, (ctx, v) =>
    d.investmentsService.createAsset(ctx, v),
  )
  add(
    "investments.updateAsset",
    "Ubah aset investasi",
    z.object({ id: s.idSchema, input: s.updateAssetSchema }).strict(),
    (ctx, v) => d.investmentsService.updateAsset(ctx, v.id, v.input),
  )
  add("investments.removeAsset", "Hapus aset investasi", id, (ctx, v) => d.investmentsService.removeAsset(ctx, v.id))
  add("read.transactions", "Cari transaksi", s.transactionListQuerySchema, (ctx, v) =>
    d.transactionsService.list(ctx, v),
  )
  add("read.plan", "Baca anggaran bulan tertentu", z.object({ month: s.monthSchema }).strict(), (ctx, v) =>
    d.plansService.get(ctx, v.month),
  )
  add("read.planned", "Baca rencana transaksi bulan tertentu", z.object({ month: s.monthSchema }).strict(), (ctx, v) =>
    d.plannedService.list(ctx, v.month),
  )
  add(
    "read.summary",
    "Baca total penerimaan dan pengeluaran rentang tanggal",
    s.transactionSummaryQuerySchema,
    (ctx, v) => d.transactionsService.summary(ctx, v.from, v.to),
  )
  add("read.zakat", "Baca perhitungan zakat", z.object({}).strict(), (ctx) => d.zakatService.summary(ctx))
  const analysis = d.advisorAnalysisService
  if (analysis)
    add(
      "read.advice",
      "Baca analisis anggaran, skenario dan proyeksi kas",
      s.advisorAnalysisQuerySchema,
      (ctx, input) => analysis.get(ctx, input),
    )
  return {
    definitions: actions,
    async context(ctx: ServiceCtx, month: string) {
      const range = s.monthDateRange(month)
      const [
        wallets,
        categories,
        incomes,
        subscriptions,
        goals,
        portfolio,
        plan,
        planned,
        payslips,
        education,
        transactions,
      ] = await Promise.all([
        // Agenda dibaca melalui read.agenda untuk rentang tanggal yang diminta.
        d.walletsService.list(ctx),
        d.categoriesService.list(ctx, {}),
        d.incomesService.list(ctx),
        d.subscriptionsService.list(ctx),
        d.goalsService.list(ctx),
        d.investmentsService.portfolio(ctx),
        d.plansService.get(ctx, month),
        d.plannedService.list(ctx, month),
        d.payslipsService.list(ctx),
        d.educationService.plan(ctx),
        d.transactionsService.list(ctx, { ...range, limit: 50 }),
      ])
      return {
        agenda: await d.agendaService.list(ctx, range.from, range.to),
        agendaSettings: await d.agendaService.settings(ctx),
        wallets,
        categories,
        incomes,
        subscriptions,
        goals,
        portfolio,
        plan,
        planned,
        payslips,
        education,
        transactions,
      }
    },
  }
}
