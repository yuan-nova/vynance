import { afterAll, beforeEach, describe, expect, test } from "bun:test"
import { agendaDevices, bookMembers, books, categories, notifications, transactions, wallets } from "@vynance/db"
import {
  type AgendaPushPayload,
  financialAnalysis,
  planSchema,
  type SendAgendaPush,
  type ServiceCtx,
} from "@vynance/shared"
import { and, eq } from "drizzle-orm"
import { cleanupUsers, createTestBook, createTestUser, testDb } from "../../db/test-fixtures"
import { newId } from "../../lib/id"
import { AdvisorAnalysisRepository } from "../advisor/advisor-analysis.repository"
import { FinancialPushRepository } from "./financial-push.repository"
import { FinancialPushService } from "./financial-push.service"
import { NotificationsRepository } from "./notifications.repository"

const a = newId(),
  b = newId(),
  c = newId(),
  now = new Date("2026-11-30T10:00:00Z")
let ctx: ServiceCtx
let risk: ReturnType<typeof financialAnalysis>["importantWarning"] = null
const notes = new NotificationsRepository(testDb)
class FixtureQueue extends FinancialPushRepository {
  override async pending(at: Date) {
    return (await super.pending(at, 200)).filter((r) => r.bookId === ctx.bookId)
  }
  override async activeBooks() {
    return [ctx]
  }
}
const queue = new FixtureQueue(testDb)
const plan = planSchema.parse({
  month: "2026-11",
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
const empty = () => ({
  ...financialAnalysis({ today: "2026-11-30", wallets: [], plan, categories: [], expenses: [], planned: [] }),
  scenario: null,
})
function service(send: SendAgendaPush) {
  return new FinancialPushService({
    repo: queue,
    notifications: notes,
    analysis: { get: async () => ({ ...empty(), importantWarning: risk }) },
    send,
    newId,
    now: () => now,
  })
}
async function device(userId = a, createdAt = new Date(now.getTime() - 10000)) {
  const id = newId()
  await testDb.insert(agendaDevices).values({
    id,
    userId,
    endpointHash: id.padEnd(64, "0"),
    subscription: {
      endpoint: `https://fcm.googleapis.com/fcm/send/${id}`,
      keys: { p256dh: `B${"a".repeat(86)}`, auth: "a".repeat(22) },
    },
    createdAt,
  })
  return id
}
async function note(userId = a, threshold = "9000", createdAt = new Date(now.getTime() - 5000)) {
  const id = newId()
  await testDb.insert(notifications).values({
    id,
    bookId: ctx.bookId,
    userId,
    kind: "budget_alert",
    data: { category: "PRIVATE_CATEGORY", month: "2026-11", threshold, pct: "90", privateAmount: "987654321" },
    createdAt,
  })
  return id
}
describe("push keuangan dan warning chat", () => {
  beforeEach(async () => {
    risk = null
    await cleanupUsers([a, b, c])
    for (const id of [a, b, c]) await createTestUser(id, `push-${id.toLowerCase()}@contoh.id`)
    ctx = { userId: a, bookId: await createTestBook(a) }
    await testDb.insert(bookMembers).values({ id: newId(), bookId: ctx.bookId, userId: b, createdBy: a })
  })
  afterAll(() => cleanupUsers([a, b, c]))
  test("dua anggota menerima hanya notifikasi sendiri; terkirim sekali dan payload tanpa nominal", async () => {
    for (const user of [a, b, c]) {
      await device(user)
      await note(user)
    }
    const payloads: AgendaPushPayload[] = []
    const svc = service(async (_sub, payload) => {
      payloads.push(payload)
      return "sent"
    })
    expect(await svc.run(now)).toBe(2)
    expect(await svc.run(now)).toBe(0)
    expect(payloads).toHaveLength(2)
    expect(JSON.stringify(payloads)).not.toContain("PRIVATE_CATEGORY")
    expect(JSON.stringify(payloads)).not.toContain("987654321")
    expect(payloads[0]?.url).toBe(`/notifikasi?buku=${ctx.bookId}`)
  }, 30000)
  test("provider gagal diulang setelah lease, bukan tiap tick, dan berhenti setelah lima percobaan", async () => {
    await device()
    await note()
    let calls = 0
    const svc = service(async () => {
      calls++
      throw new Error("provider down")
    })
    await svc.run(now)
    await svc.run(new Date(now.getTime() + 119000))
    expect(calls).toBe(1)
    for (let i = 1; i < 7; i++) await svc.run(new Date(now.getTime() + i * 121000))
    expect(calls).toBe(5)
  }, 30000)
  test("endpoint expired dihapus tetapi notifikasi di aplikasi tetap tersedia", async () => {
    const id = await device()
    await note()
    expect(await service(async () => "expired").run(now)).toBe(0)
    expect(await testDb.select().from(agendaDevices).where(eq(agendaDevices.id, id))).toHaveLength(0)
    expect(await notes.list(ctx.bookId, a, 10)).toHaveLength(1)
  }, 30000)
  test("riwayat sebelum aktivasi, sudah dibaca, keluar buku, dan pengaturan mati tidak dikirim", async () => {
    await device(a, new Date(now.getTime() - 1000))
    await note(a)
    expect(await queue.pending(now)).toHaveLength(0)
    await device(b)
    const id = await note(b)
    await testDb.update(notifications).set({ readAt: now }).where(eq(notifications.id, id))
    expect(await queue.pending(now)).toHaveLength(0)
    await note(b)
    await testDb
      .update(bookMembers)
      .set({ leftAt: now })
      .where(and(eq(bookMembers.bookId, ctx.bookId), eq(bookMembers.userId, b)))
    expect(await queue.pending(now)).toHaveLength(0)
    await note(a, "10000", now)
    await notes.setAlertsEnabled(ctx.bookId, false)
    expect(await queue.pending(now)).toHaveLength(0)
    await notes.setAlertsEnabled(ctx.bookId, true)
    await testDb.update(books).set({ deletedAt: now, purgeAfter: now }).where(eq(books.id, ctx.bookId))
    expect(await queue.pending(now)).toHaveLength(0)
  }, 30000)
  test("warning chat tidak berulang; eskalasi boleh muncul dan setting off dihormati", async () => {
    const svc = service(async () => "sent")
    await note(a)
    expect(await svc.chatWarning(ctx)).toContain("90%")
    expect(await svc.chatWarning(ctx)).toBeNull()
    await note(a, "10000", now)
    expect(await svc.chatWarning(ctx)).toContain("mencapai")
    await notes.financialWarning(ctx.bookId, "cashflow:2026-12-01", { date: "2026-12-01", shortfall: "100000" }, newId)
    await notes.financialWarning(ctx.bookId, "cashflow:2026-12-01", { date: "2026-12-01", shortfall: "100000" }, newId)
    expect((await notes.list(ctx.bookId, a, 20)).filter((n) => n.kind === "cashflow_risk")).toHaveLength(1)
    risk = {
      key: "cashflow:2026-12-01",
      date: "2026-12-01",
      shortfall: "100000",
      basis: "pending_plans_not_confirmation_of_unpaid_bills",
      severity: "warning",
    }
    expect(await svc.chatWarning(ctx)).toContain("kas tercatat")
    expect(await svc.chatWarning(ctx)).toBeNull()
    await notes.setAlertsEnabled(ctx.bookId, false)
    expect(await svc.chatWarning(ctx)).toBeNull()
  }, 30000)
  test("dua worker bersamaan hanya mengklaim satu pengiriman per perangkat", async () => {
    await device()
    await note()
    let calls = 0
    const send: SendAgendaPush = async () => {
      calls++
      return "sent"
    }
    const results = await Promise.all([service(send).run(now), service(send).run(now)])
    expect(results.reduce((a, b) => a + b, 0)).toBe(1)
    expect(calls).toBe(1)
  }, 30000)
  test("risiko yang selesai berhenti ditampilkan/dikirim, dan kondisi baru boleh mengaktifkan warning kembali", async () => {
    await device()
    const svc = service(async () => "sent")
    risk = {
      key: "cashflow:2026-12-01",
      date: "2026-12-01",
      shortfall: "100000",
      basis: "pending_plans_not_confirmation_of_unpaid_bills",
      severity: "warning",
    }
    await svc.evaluate(ctx)
    expect(await svc.run(now)).toBe(1)
    risk = null
    await svc.evaluate(ctx)
    expect(await svc.chatWarning(ctx)).toBeNull()
    expect((await notes.list(ctx.bookId, a, 10))[0]?.data.resolved).toBe("true")
    risk = {
      key: "cashflow:2026-12-01",
      date: "2026-12-01",
      shortfall: "120000",
      basis: "pending_plans_not_confirmation_of_unpaid_bills",
      severity: "warning",
    }
    await svc.evaluate(ctx)
    expect(await svc.run(now)).toBe(1)
  }, 30000)
  test("analisis mengagregasi seluruh transaksi, bukan hanya 50 terakhir; transfer dan data terhapus tidak dihitung", async () => {
    const [wallet, otherWallet] = await testDb.select().from(wallets).where(eq(wallets.bookId, ctx.bookId)).limit(2)
    const [category] = await testDb.select().from(categories).where(eq(categories.bookId, ctx.bookId)).limit(1)
    if (!wallet || !otherWallet || !category) throw new Error("Missing fixture")
    const row = {
      bookId: ctx.bookId,
      createdBy: a,
      walletId: wallet.id,
      categoryId: category.id,
      amount: 1000n,
      txDate: "2026-11-20",
    }
    await testDb
      .insert(transactions)
      .values([
        ...Array.from({ length: 60 }, () => ({ ...row, id: newId(), type: "expense" as const })),
        { ...row, id: newId(), type: "transfer", amount: 10000n, toWalletId: otherWallet.id, categoryId: null },
        { ...row, id: newId(), type: "expense", deletedAt: now },
      ])
    const data = await new AdvisorAnalysisRepository(testDb).dailyExpenses(ctx, "2026-11-01", "2026-11-30")
    expect(data).toEqual([{ date: "2026-11-20", categoryId: category.id, amount: "60000" }])
  }, 30000)
})
