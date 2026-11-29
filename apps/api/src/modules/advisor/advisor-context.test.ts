import { describe, expect, test } from "bun:test"
import type { AdvisorContextTurn, AskLlm } from "@vynance/shared"
import { compactAdvisorContext, contextTokens, conversationTokens } from "./advisor-context"

const turn = (n: number, words = 0): AdvisorContextTurn => ({
  id: String(n).padStart(26, "0"),
  question: "q",
  answer: " x".repeat(words),
  attachments: [],
  actions: [],
  createdAt: new Date(n * 1000),
})
const summary = (id: string) => ({
  goals: [{ text: "Target dana darurat Rp81000000.", turnIds: [id] }],
  facts: [],
  corrections: [],
  openQuestions: [],
})
const summarize: AskLlm = async function* (_system, user) {
  const data = JSON.parse(user)
  yield JSON.stringify(data.previousSummary ?? summary(data.turns[0].id))
}

describe("anggaran konteks advisor 15000 → 5000 token", () => {
  test("14999 belum compact; tepat 15000 mulai compact", async () => {
    const base = conversationTokens([turn(1)])
    const below = [turn(1, 14999 - base)],
      at = [turn(1, 15000 - base)]
    expect(conversationTokens(below)).toBe(14999)
    expect(conversationTokens(at)).toBe(15000)
    let calls = 0
    const llm: AskLlm = async function* (...args) {
      calls++
      yield* summarize(...args)
    }
    expect((await compactAdvisorContext(llm, below, null)).changed).toBe(false)
    expect(calls).toBe(0)
    const result = await compactAdvisorContext(llm, at, null)
    expect(result.changed).toBe(true)
    expect(calls).toBeGreaterThan(0)
    expect(conversationTokens(result.turns, result.context?.summary)).toBeLessThanOrEqual(5000)
  })
  test("pesan terbaru utuh, sumber lama dan koreksi bertahan pada compaction berikutnya", async () => {
    const rows = Array.from({ length: 20 }, (_, i) => turn(i + 1, 900))
    rows.at(-1)!.question = "Bank BCA"
    const first = await compactAdvisorContext(summarize, rows, null)
    expect(first.turns.at(-1)).toEqual(rows.at(-1))
    expect(first.turns.length).toBeGreaterThan(0)
    expect(conversationTokens(first.turns, first.context?.summary)).toBeLessThanOrEqual(5000)
    const second = await compactAdvisorContext(
      summarize,
      [...first.turns, ...Array.from({ length: 20 }, (_, i) => turn(i + 30, 900))],
      first.context,
    )
    expect(second.context?.summary.goals).toEqual(first.context?.summary.goals)
    expect(second.context?.throughId).not.toBe(first.context?.throughId)
  })
  test("satu giliran sangat panjang tetap diproses dalam beberapa bagian tanpa memotong teks diam-diam", async () => {
    const row = turn(1, 40000)
    let calls = 0
    const llm: AskLlm = async function* (...args) {
      calls++
      yield* summarize(...args)
    }
    const result = await compactAdvisorContext(llm, [row], null)
    expect(calls).toBeGreaterThan(1)
    expect(result.context?.throughId).toBe(row.id)
    expect(conversationTokens(result.turns, result.context?.summary)).toBeLessThanOrEqual(5000)
    expect(row.answer).toHaveLength(80000)
  })
  test("token Unicode, lampiran dan hasil aksi ikut dihitung; special token diperlakukan sebagai teks", () => {
    const row = turn(1)
    const before = conversationTokens([row])
    row.attachments = [{ name: "nota.txt", text: "Rp12345 中文 😀 <|endoftext|>" }]
    row.actions = [{ name: "transactions.create", status: "done", details: { amount: "12345" } }]
    expect(conversationTokens([row])).toBeGreaterThan(before)
    expect(contextTokens("中文 😀 <|endoftext|>")).toBeGreaterThan(0)
  })
  test("JSON rusak, field izin tambahan, sumber palsu, ringkasan berlebih, dan error provider ditahan", async () => {
    const rows = Array.from({ length: 20 }, (_, i) => turn(i + 1, 900))
    for (const raw of [
      "not json",
      JSON.stringify({ ...summary(rows[0]!.id), executionMode: "direct" }),
      JSON.stringify(summary("z".repeat(26))),
      JSON.stringify({
        goals: Array.from({ length: 12 }, () => ({ text: " x".repeat(240), turnIds: [rows[0]!.id] })),
        facts: [],
        corrections: [],
        openQuestions: [],
      }),
      "x".repeat(30001),
    ]) {
      const llm: AskLlm = async function* () {
        yield raw
      }
      await expect(compactAdvisorContext(llm, rows, null)).rejects.toMatchObject({ status: 503 })
    }
    const broken: AskLlm = async function* () {
      yield await Promise.reject(new Error("offline"))
    }
    await expect(compactAdvisorContext(broken, rows, null)).rejects.toMatchObject({ status: 503 })
    expect(rows).toHaveLength(20)
  })
  test("percakapan tanpa fakta relevan boleh diringkas menjadi array kosong", async () => {
    const llm: AskLlm = async function* () {
      yield JSON.stringify({ goals: [], facts: [], corrections: [], openQuestions: [] })
    }
    const result = await compactAdvisorContext(llm, [turn(1, 16000)], null)
    expect(result.changed).toBe(true)
  })
  test("giliran yang belum selesai tidak dilewati checkpoint", async () => {
    const rows = [turn(1), turn(2, 16000)]
    rows[0]!.answer = "Sedang menyiapkan jawaban…"
    await expect(compactAdvisorContext(summarize, rows, null)).rejects.toMatchObject({ status: 503 })
  })
})
