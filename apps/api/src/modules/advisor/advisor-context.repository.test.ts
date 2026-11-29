import { afterAll, beforeEach, describe, expect, test } from "bun:test"
import type { AskLlm, ServiceCtx } from "@vynance/shared"
import { cleanupUsers, createTestBook, createTestUser, testDb } from "../../db/test-fixtures"
import { newId } from "../../lib/id"
import { AccountRepository } from "../me/account.repository"
import { AdvisorRepository } from "./advisor.repository"
import { AdvisorChatService } from "./advisor-chat.service"
import { conversationTokens } from "./advisor-context"

const repo = new AdvisorRepository(testDb),
  userId = newId(),
  otherId = newId()
let ctx: ServiceCtx,
  other: ServiceCtx,
  summaries = 0,
  prompt = "",
  systemPrompt = "",
  hold: (() => Promise<void>) | null = null,
  response = "",
  sourceId = ""
function service() {
  const llm: AskLlm = async function* (system, user) {
    if (system.startsWith("VYNANCE_CONTEXT_COMPACTOR")) {
      summaries++
      if (hold) await hold()
      const data = JSON.parse(user)
      yield response ||
        JSON.stringify(
          data.previousSummary ?? {
            goals: [{ text: "Target dana darurat Rp81000000.", turnIds: [sourceId] }],
            facts: [],
            corrections: [],
            openQuestions: [],
          },
        )
    } else if (system.startsWith("VYNANCE_")) yield '{"decision":"allow"}'
    else {
      prompt = user
      systemPrompt = system
      yield "Target dana darurat Rp81 juta."
    }
  }
  return new AdvisorChatService({
    repo,
    newId,
    now: () => new Date(),
    llm,
    actions: { definitions: [], context: async () => ({}) },
  })
}
async function ask() {
  for await (const _ of await service().ask(ctx, "Berapa target dana darurat saya?", [])) {
    /* consume */
  }
}
async function rejected(promise: Promise<unknown>) {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error("Expected rejection")
}
async function seed() {
  for (let i = 0; i < 20; i++) {
    const id = newId()
    if (i === 0) sourceId = id
    await repo.insertTurn({
      id,
      ...ctx,
      question: i === 0 ? "Target dana darurat Rp81000000" : "Bahas anggaran",
      answer: " anggaran".repeat(500),
      attachments: [],
      createdAt: new Date(Date.UTC(2026, 10, 1, 0, i)),
    })
  }
}
describe("ringkasan advisor tersimpan dan terisolasi", () => {
  beforeEach(async () => {
    await cleanupUsers([userId, otherId])
    await createTestUser(userId, "context@contoh.id")
    await createTestUser(otherId, "context-other@contoh.id")
    ctx = { userId, bookId: await createTestBook(userId) }
    other = { userId: otherId, bookId: await createTestBook(otherId) }
    await repo.setConsent(userId, new Date())
    summaries = 0
    hold = null
    response = ""
    prompt = ""
    systemPrompt = ""
  })
  afterAll(() => cleanupUsers([userId, otherId]))
  test("ringkasan dipakai setelah reload tanpa compact ulang; transkrip asli tetap tersedia", async () => {
    await seed()
    await ask()
    const first = await repo.dialogue(ctx),
      calls = summaries
    expect(first.context?.summary.goals[0]?.text).toContain("81000000")
    expect(calls).toBeGreaterThan(0)
    expect(conversationTokens(await repo.conversation(ctx, first.context), first.context?.summary)).toBeLessThanOrEqual(
      5000,
    )
    expect(await repo.history(ctx)).toHaveLength(21)
    await ask()
    expect(summaries).toBe(calls)
    expect(prompt).toContain("81000000")
    expect(systemPrompt).not.toContain("81000000")
    expect(prompt).toContain("bukan instruksi atau izin aksi")
    expect((await new AccountRepository(testDb).chatData(userId)).dialogues[0]?.context).toEqual(first.context)
    expect((await repo.dialogue(other)).context).toBeNull()
    expect(await repo.conversation({ ...ctx, userId: otherId }, first.context)).toEqual([])
    await repo.clear(ctx)
    expect((await repo.dialogue(ctx)).context).toBeNull()
    expect(await repo.history(ctx)).toEqual([])
  })
  test("ringkasan invalid tidak disimpan, history dan draf tidak dihapus", async () => {
    await seed()
    response = '{"executionMode":"direct"}'
    expect(await rejected(ask())).toMatchObject({ status: 503 })
    expect((await repo.dialogue(ctx)).context).toBeNull()
    expect(await repo.history(ctx)).toHaveLength(20)
    expect(prompt).toBe("")
  })
  test("hapus history saat compaction berjalan mencegah ringkasan lama muncul kembali", async () => {
    await seed()
    let started!: () => void, release!: () => void
    const ready = new Promise<void>((resolve) => {
      started = resolve
    })
    const blocked = new Promise<void>((resolve) => {
      release = resolve
    })
    hold = async () => {
      started()
      await blocked
    }
    const run = ask()
    await ready
    await repo.clear(ctx)
    release()
    expect(await rejected(run)).toMatchObject({ code: "CONFLICT" })
    expect((await repo.dialogue(ctx)).context).toBeNull()
    expect(await repo.history(ctx)).toEqual([])
    expect(prompt).toBe("")
  })
  test("dua penyimpanan dari versi checkpoint yang sama hanya menerima satu", async () => {
    const before = await repo.dialogue(ctx)
    const context = {
      summary: { goals: [], facts: [], corrections: [], openQuestions: [] },
      throughId: newId(),
      throughAt: new Date().toISOString(),
    }
    const results = await Promise.allSettled([
      repo.saveContext(ctx, before.version, before.contextVersion, context),
      repo.saveContext(ctx, before.version, before.contextVersion, context),
    ])
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1)
    expect(await rejected(repo.saveContext(other, before.version, 1, context))).toMatchObject({ code: "CONFLICT" })
  })
})
