import { createHash } from "node:crypto"
import { mkdir, writeFile } from "node:fs/promises"
import { cleanupUsers, createTestBook, createTestUser, testDb } from "../apps/api/src/db/test-fixtures"
import { UnitOfWork } from "../apps/api/src/db/unit-of-work"
import { newId } from "../apps/api/src/lib/id"
import { createOpenRouterAsk } from "../apps/api/src/lib/llm"
import { AdvisorRepository } from "../apps/api/src/modules/advisor/advisor.repository"
import { createAdvisorActions } from "../apps/api/src/modules/advisor/advisor-actions"
import { AdvisorChatService } from "../apps/api/src/modules/advisor/advisor-chat.service"
import { AgendaRepository } from "../apps/api/src/modules/agenda/agenda.repository"
import { AgendaService } from "../apps/api/src/modules/agenda/agenda.service"

const target = new URL(process.env.DATABASE_URL ?? "mysql://vynance:vynance_dev@localhost:12306/vynance")
if (!["localhost", "127.0.0.1"].includes(target.hostname) || process.env.NODE_ENV === "production")
  throw new Error("Local QA only")
const llm = createOpenRouterAsk({
  apiKey: process.env.LLM_API_KEY,
  baseUrl: process.env.LLM_BASE_URL,
  model: process.env.LLM_MODEL ?? "anthropic/claude-opus-5.5",
  tracer: null,
})
if (!llm) throw new Error("LLM_API_KEY required")
const uid = newId(),
  out = "docs/qa/agenda/ai-results.json",
  results: unknown[] = []
const repo = new AdvisorRepository(testDb)
const agenda = new AgendaService({
  uow: new UnitOfWork(testDb, (exec) => ({ agenda: new AgendaRepository(exec) })),
  repo: new AgendaRepository(testDb),
  newId,
  now: () => new Date(),
  publicKey: null,
  sendPush: null,
  hash: (v) => createHash("sha256").update(v).digest("hex"),
})
try {
  await createTestUser(uid, `agenda-ai-${uid}@test.invalid`)
  const ctx = { userId: uid, bookId: await createTestBook(uid) }
  await repo.setConsent(uid, new Date())
  const catalog = createAdvisorActions({ agendaService: agenda } as Parameters<typeof createAdvisorActions>[0])
  const chat = new AdvisorChatService({
    repo,
    newId,
    now: () => new Date(),
    llm,
    actions: {
      definitions: catalog.definitions.filter((a) => a.name.startsWith("agenda.") || a.name === "read.agenda"),
      context: async () => ({
        wallets: [],
        agenda: await agenda.list(ctx, "2026-12-01", "2026-12-31"),
        agendaSettings: await agenda.settings(ctx),
      }),
    },
  })
  for (const [question, expected] of [
    ["Tambahkan agenda servis motor tanggal 4 Desember 2026 jam 09:00. Pakai pengingat default.", "agenda.create"],
    ["Ubah agenda servis motor tadi menjadi jam 10:30 tanggal yang sama. Jangan ubah pengingatnya.", "agenda.update"],
    [
      "Tambahkan pengingat bayar utang ke Budi Rp500.000 tanggal 5 Desember 2026 jam 14:00. Ini hanya agenda utang, jangan catat transaksi. Ingatkan 60 dan 5 menit sebelum.",
      "agenda.create",
    ],
  ]) {
    let answer = ""
    for await (const text of await chat.ask(ctx, question, [])) answer += text
    const turn = (await chat.history(ctx)).at(-1)
    const action = turn?.actions.find((a) => a.name === expected && a.status === "pending")
    results.push({
      question,
      answer,
      expected,
      proposed: turn?.actions.map((a) => ({ name: a.name, status: a.status })),
      passed: !!action,
    })
    await mkdir("docs/qa/agenda", { recursive: true })
    await writeFile(out, JSON.stringify(results, null, 2))
    if (!action) throw new Error(`Expected ${expected} proposal`)
    await chat.execute(ctx, action.id)
    console.log(`AI agenda: ${expected} passed`)
  }
  const items = (await agenda.list(ctx, "2026-12-01", "2026-12-31")).items
  if (
    items.length !== 2 ||
    items.find((a) => a.date === "2026-12-04")?.time !== "10:30" ||
    items.find((a) => a.kind === "debt")?.offsets.join(",") !== "60,5"
  )
    throw new Error("Saved agenda values mismatch")
  console.log("AI agenda create/edit and debt reminder checks passed.")
} finally {
  await cleanupUsers([uid])
  await testDb.$client.end()
}
