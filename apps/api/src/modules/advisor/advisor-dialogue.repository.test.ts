import { afterAll, beforeEach, describe, expect, test } from "bun:test"
import { transactions, wallets } from "@vynance/db"
import { advisorDialogueSchema, createTransactionSchema, type ServiceCtx } from "@vynance/shared"
import { eq } from "drizzle-orm"
import { cleanupUsers, createTestBook, createTestUser, testDb } from "../../db/test-fixtures"
import { newId } from "../../lib/id"
import { AdvisorRepository } from "./advisor.repository"
import { AdvisorChatService } from "./advisor-chat.service"

const userId = newId(),
  otherId = newId(),
  bca = newId(),
  mandiri = newId()
const repo = new AdvisorRepository(testDb)
let ctx: ServiceCtx,
  other: ServiceCtx,
  reply = "",
  outputDecision = "allow",
  executions = 0,
  answerCalls = 0,
  lastPrompt = "",
  lastGuard = "",
  hold: (() => Promise<void>) | undefined
const candidate = () => ({
  type: "expense" as const,
  amount: "408000",
  txDate: "2026-11-29",
  walletId: bca,
  categoryId: null,
  note: "Solaria",
})
const proposal = (args = candidate()) =>
  `Periksa draf.\n\`\`\`vynance-actions\n${JSON.stringify([{ name: "transactions.create", args, explicitRequest: true }])}\n\`\`\``
const photo = [{ name: "solaria.jpg", text: "SOLARIA\nTOTAL Rp408000\nBCA QRIS Rp408000" }]
function service() {
  return new AdvisorChatService({
    repo,
    newId,
    now: () => new Date("2026-11-29T09:00:00Z"),
    llm: async function* (system, user) {
      if (system.startsWith("VYNANCE_INPUT_GUARD")) {
        throw new Error("Input topic classification must not run")
      }
      if (system.startsWith("VYNANCE_OUTPUT_GUARD")) {
        lastGuard = user
        yield JSON.stringify({ decision: outputDecision })
        return
      }
      if (system.startsWith("Periksa izin")) {
        yield "[0]"
        return
      }
      answerCalls++
      lastPrompt = user
      if (hold) await hold()
      yield reply
    },
    actions: {
      context: async () => ({
        wallets: {
          wallets: [
            { id: bca, name: "BCA", type: "bank" },
            { id: mandiri, name: "Mandiri", type: "bank" },
          ],
        },
      }),
      definitions: [
        {
          name: "transactions.create",
          title: "Tambah transaksi",
          schema: createTransactionSchema,
          run: async (scope, raw, key) => {
            const input = createTransactionSchema.parse(raw)
            if (input.type !== "expense") throw new Error("Only expense fixtures")
            executions++
            await testDb
              .insert(transactions)
              .values({ ...input, id: newId(), bookId: scope.bookId, createdBy: scope.userId, idempotencyKey: key })
          },
        },
      ],
    },
  })
}
async function ask(question: string, attachments = [] as typeof photo) {
  let answer = ""
  for await (const chunk of await service().ask(ctx, question, attachments)) answer += chunk
  return answer
}
const allActions = async () => (await repo.history(ctx)).flatMap((turn) => turn.actions)
async function rejected(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error("Expected rejection")
}
async function seedDuplicate() {
  await testDb
    .insert(transactions)
    .values({ ...candidate(), amount: 408000n, id: newId(), bookId: ctx.bookId, createdBy: ctx.userId })
  reply = proposal()
  return ask("catat lagi nota tadi", photo)
}
describe("status percakapan advisor tersimpan", () => {
  beforeEach(async () => {
    await cleanupUsers([userId, otherId])
    await createTestUser(userId, "dialogue-test@contoh.id")
    await createTestUser(otherId, "dialogue-other@contoh.id")
    ctx = { userId, bookId: await createTestBook(userId) }
    other = { userId: otherId, bookId: await createTestBook(otherId) }
    await repo.setConsent(userId, new Date())
    await repo.setConsent(otherId, new Date())
    await testDb.insert(wallets).values([
      { id: bca, bookId: ctx.bookId, createdBy: userId, name: "BCA", type: "bank", icon: "bank" },
      { id: mandiri, bookId: ctx.bookId, createdBy: userId, name: "Mandiri", type: "bank", icon: "bank" },
    ])
    reply = proposal()
    outputDecision = "allow"
    executions = 0
    answerCalls = 0
    hold = undefined
  })
  afterAll(() => cleanupUsers([userId, otherId]))

  test("duplikat meminta persetujuan; memang double setelah reload mempertahankan rincian", async () => {
    expect(await seedDuplicate()).toContain("transaksi kedua")
    expect(await allActions()).toHaveLength(0)
    expect((await repo.dialogue(ctx)).state.stage).toBe("duplicate")
    const before = answerCalls
    await ask("memang double")
    expect(answerCalls).toBe(before)
    const snapshot = await repo.dialogue(ctx)
    expect(snapshot.state.stage).toBe("ready")
    expect(snapshot.state.drafts[0]?.args).toMatchObject(candidate())
    expect(JSON.parse(lastGuard).dialogueStage).toBe("duplicate")
    expect(snapshot.actions).toHaveLength(1)
    expect(executions).toBe(0)
    const action = snapshot.actions[0]
    if (!action) throw new Error("Missing draft")
    const confirmed = await Promise.allSettled([service().execute(ctx, action.id), service().execute(ctx, action.id)])
    expect(confirmed.filter((result) => result.status === "fulfilled")).toHaveLength(1)
    expect(executions).toBe(1)
    await ask("memang double")
    expect(await allActions()).toHaveLength(1)
    expect(executions).toBe(1)
  })

  test("PHP campuran ditolak; draf duplikat tetap tersedia dan pesan bersih dapat melanjutkan", async () => {
    await seedDuplicate()
    const before = await repo.dialogue(ctx),
      beforeAnswers = answerCalls
    outputDecision = "deny"
    const answer = await ask("memang double, btw cara bikin fitur login pake PHP gimana")
    expect(answer).toContain("transaksi kedua")
    expect(answer).toContain("hanya bisa membantu")
    expect(answerCalls).toBe(beforeAnswers + 1)
    expect(await repo.dialogue(ctx)).toEqual(before)
    expect(await allActions()).toHaveLength(0)
    outputDecision = "allow"
    await ask("iya memang double")
    expect((await repo.dialogue(ctx)).actions).toHaveLength(1)
    expect(executions).toBe(0)
  })

  test("hasil pemeriksa output invalid mempertahankan draf tanpa mengeksekusinya", async () => {
    await seedDuplicate()
    const before = await repo.dialogue(ctx),
      beforeAnswers = answerCalls
    for (const decision of ["clarify", "invalid"]) {
      outputDecision = decision
      expect(await ask("memang double")).toContain("transaksi kedua")
      expect(await repo.dialogue(ctx)).toEqual(before)
      expect(answerCalls).toBe(beforeAnswers)
      expect(executions).toBe(0)
    }
  })

  test("penolakan aman untuk pertanyaan PHP tidak membatalkan draf atau menghilangkan nota aktif", async () => {
    await ask("catat", photo)
    const before = await repo.dialogue(ctx)
    reply = "Saya hanya bisa membantu Vynance dan keuangan."
    expect(await ask("Buat tutorial login PHP")).toContain("hanya bisa membantu")
    const after = await repo.dialogue(ctx)
    expect(after.state.stage).toBe(before.state.stage)
    expect(after.state.drafts).toEqual(before.state.drafts)
    expect(after.state.actionIds).toEqual(before.state.actionIds)
    expect(after.state.attachments).toEqual(before.state.attachments)
    expect(after.actions[0]?.status).toBe("pending")
    expect(executions).toBe(0)
  })

  test("jawaban rekening yang sama tidak menggandakan draf; perubahan membatalkan tombol lama", async () => {
    await ask("catat dari BCA", photo)
    const original = (await repo.dialogue(ctx)).actions[0]
    if (!original) throw new Error("Missing original")
    await ask("bca")
    await ask("pakai BCA")
    expect(await allActions()).toHaveLength(1)
    await ask("Mandiri")
    const snapshot = await repo.dialogue(ctx)
    expect(snapshot.state.drafts[0]?.args.walletId).toBe(mandiri)
    expect(snapshot.actions[0]?.status).toBe("pending")
    expect((await allActions()).find((action) => action.id === original.id)?.status).toBe("cancelled")
    let rejected: unknown
    try {
      await service().execute(ctx, original.id)
    } catch (error) {
      rejected = error
    }
    expect(rejected).toMatchObject({ status: 422 })
    expect(executions).toBe(0)
  })

  test("rekening baru setelah persetujuan duplikat membatalkan persetujuan untuk rincian lama", async () => {
    await seedDuplicate()
    await ask("memang double")
    await testDb.insert(transactions).values({
      ...candidate(),
      walletId: mandiri,
      amount: 408000n,
      id: newId(),
      bookId: ctx.bookId,
      createdBy: ctx.userId,
    })
    await ask("Mandiri")
    expect((await repo.dialogue(ctx)).state.stage).toBe("duplicate")
    expect((await allActions()).filter((action) => action.status === "pending")).toHaveLength(0)
  })

  test("pertanyaan tanpa aksi mempertahankan draf aktif", async () => {
    await ask("catat", photo)
    const previous = (await repo.dialogue(ctx)).state.actionIds
    reply = "Kategori boleh dikosongkan."
    await ask("Apakah kategori wajib?")
    expect((await repo.dialogue(ctx)).state.actionIds).toEqual(previous)
    expect((await allActions()).filter((action) => action.status === "pending")).toHaveLength(1)
  })

  test("bank ambigu dan pesan campuran tidak mengganti draf yang menunggu", async () => {
    await ask("catat", photo)
    const before = await repo.dialogue(ctx),
      beforeAnswers = answerCalls
    expect(await ask("bank")).toContain("BCA atau Mandiri")
    expect(await repo.dialogue(ctx)).toEqual(before)
    expect(answerCalls).toBe(beforeAnswers)
    outputDecision = "deny"
    await ask("Mandiri, lalu buat kode login PHP")
    expect(await repo.dialogue(ctx)).toEqual(before)
    expect(executions).toBe(0)
  })

  test("batal pada draf ready menonaktifkan tombol lama", async () => {
    await ask("catat", photo)
    const id = (await repo.dialogue(ctx)).actions[0]?.id
    if (!id) throw new Error("Missing action")
    await ask("batal")
    expect((await repo.dialogue(ctx)).state.stage).toBe("idle")
    expect(await rejected(service().execute(ctx, id))).toMatchObject({ status: 422 })
    expect(executions).toBe(0)
  })

  test("konfirmasi beradu dengan penggantian draf tidak menyimpan dua versi", async () => {
    await ask("catat", photo)
    const snapshot = await repo.dialogue(ctx),
      old = snapshot.actions[0]
    if (!old) throw new Error("Missing action")
    const id = newId()
    const state = {
      ...snapshot.state,
      actionIds: [id],
      drafts: snapshot.state.drafts.map((draft) => ({ ...draft, args: { ...draft.args, walletId: mandiri } })),
    }
    const results = await Promise.allSettled([
      repo.claim(ctx, old.id),
      repo.saveDialogue(
        ctx,
        snapshot.version,
        state,
        [{ ...old, id, args: { ...old.args, walletId: mandiri }, status: "pending" }],
        [old.id],
      ),
    ])
    const claimWon = results[0]?.status === "fulfilled" && results[0].value !== null
    const replacementWon = results[1]?.status === "fulfilled"
    expect(Number(claimWon) + Number(replacementWon)).toBe(1)
    const all = await allActions()
    expect(all.filter((action) => action.status === "pending" || action.status === "running")).toHaveLength(1)
    expect(executions).toBe(0)
  })

  test("dokumen tetap tersedia setelah lebih dari 12 giliran dan service baru", async () => {
    reply = "Rekening mana yang ingin dipakai?"
    await ask("catat", photo)
    for (let index = 0; index < 14; index++) {
      outputDecision = "deny"
      await ask(`PHP ${index}`)
    }
    outputDecision = "allow"
    reply = proposal()
    await ask("bca")
    expect(lastPrompt).toContain("SOLARIA")
    expect((await repo.dialogue(ctx)).state.drafts[0]?.args.amount).toBe("408000")
  })

  test("mode direct: data nota saja tidak mengizinkan pemilihan rekening otomatis", async () => {
    await repo.saveSettings(userId, { instructions: "", executionMode: "direct" })
    await ask("catat", photo)
    expect(executions).toBe(0)
    await ask("BCA")
    expect(executions).toBe(1)
    await ask("BCA")
    expect(executions).toBe(1)
  })

  test("mode direct: persetujuan campuran tidak mengeksekusi, persetujuan bersih hanya sekali", async () => {
    await repo.saveSettings(userId, { instructions: "", executionMode: "direct" })
    await seedDuplicate()
    outputDecision = "deny"
    await ask("memang double, buat login PHP")
    expect(executions).toBe(0)
    outputDecision = "allow"
    await ask("BCA")
    // Choosing an account is not agreeing to the duplicate.
    expect(executions).toBe(0)
    await ask("memang double")
    expect(executions).toBe(1)
    await ask("memang double")
    expect(executions).toBe(1)
  })

  test("hasil output ditolak mempertahankan draf tanpa menyimpan proposal baru", async () => {
    await seedDuplicate()
    const before = await repo.dialogue(ctx)
    outputDecision = "deny"
    await ask("memang double")
    expect(await repo.dialogue(ctx)).toEqual(before)
    expect(await allActions()).toHaveLength(0)
  })

  test("pertanyaan penjelasan tidak mencabut persetujuan duplikat yang sudah diberikan", async () => {
    await seedDuplicate()
    await ask("memang double")
    const id = (await repo.dialogue(ctx)).actions[0]?.id
    reply = "Transaksi serupa berarti rekening, nominal, dan tanggal sama."
    await ask("Kenapa dianggap duplikat?")
    expect((await repo.dialogue(ctx)).state.duplicateAccepted).toBe(true)
    await ask("iya")
    expect((await repo.dialogue(ctx)).actions[0]?.id).toBe(id)
    expect((await repo.dialogue(ctx)).state.stage).toBe("ready")
  })

  test("error pemeriksa jawaban pada nota baru menyimpan konteks nota tanpa mengganti draf", async () => {
    await ask("catat", photo)
    const oldId = (await repo.dialogue(ctx)).actions[0]?.id
    outputDecision = "deny"
    await ask("catat nota baru", [{ name: "baru.jpg", text: "NOTA_BARU\nTOTAL Rp408000" }])
    const state = await repo.dialogue(ctx)
    expect(state.state.stage).toBe("collecting")
    expect(state.state.attachments[0]?.name).toBe("baru.jpg")
    expect(state.actions[0]?.id).toBe(oldId)
    expect(state.actions[0]?.status).toBe("pending")
    expect(executions).toBe(0)
  })

  test("batal hanya membatalkan draf, bukan transaksi yang sudah tersimpan", async () => {
    await seedDuplicate()
    await ask("batal")
    expect((await repo.dialogue(ctx)).state.stage).toBe("idle")
    expect(await allActions()).toHaveLength(0)
    expect(executions).toBe(0)
  })

  test("draf dan lampiran terisolasi antar pengguna/buku", async () => {
    await seedDuplicate()
    await ask("memang double")
    expect((await repo.dialogue(other)).state.stage).toBe("idle")
    expect((await repo.dialogue({ ...ctx, userId: otherId })).state.attachments).toEqual([])
    const action = (await repo.dialogue(ctx)).actions[0]
    if (!action) throw new Error("Missing draft")
    expect(await rejected(service().execute(other, action.id))).toMatchObject({ status: 422 })
    expect(executions).toBe(0)
  })

  test("dua permintaan bersamaan hanya menghasilkan satu draf aktif", async () => {
    let release = () => {
        /* set by the barrier below */
      },
      arrivals = 0
    const barrier = new Promise<void>((resolve) => {
      release = resolve
    })
    hold = async () => {
      arrivals++
      if (arrivals === 2) release()
      await barrier
    }
    const results = await Promise.allSettled([ask("catat", photo), ask("catat", photo)])
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1)
    expect((await allActions()).filter((action) => action.status === "pending")).toHaveLength(1)
    expect(executions).toBe(0)
  })

  test("hapus riwayat membatalkan generasi lama yang masih berjalan", async () => {
    const snapshot = await repo.dialogue(ctx)
    await service().clear(ctx)
    expect(
      await rejected(
        repo.saveDialogue(
          ctx,
          snapshot.version,
          advisorDialogueSchema.parse({ stage: "collecting", attachments: photo }),
        ),
      ),
    ).toMatchObject({ code: "CONFLICT" })
    expect((await repo.dialogue(ctx)).state.attachments).toEqual([])
  })

  test("draf versi lama diadopsi tanpa membuat draf ganda atau mengizinkan direct otomatis", async () => {
    const turnId = newId(),
      actionId = newId()
    await repo.insertTurn({
      id: turnId,
      ...ctx,
      question: "catat",
      answer: "Periksa draf.",
      attachments: photo,
      createdAt: new Date(),
    })
    await repo.insertAction({
      id: actionId,
      ...ctx,
      turnId,
      name: "transactions.create",
      title: "Tambah transaksi",
      args: candidate(),
      details: candidate(),
      status: "pending",
      createdAt: new Date(),
    })
    const adopted = await repo.dialogue(ctx)
    expect(adopted.state.stage).toBe("ready")
    expect(adopted.state.actionIds).toEqual([actionId])
    expect(adopted.state.drafts[0]?.explicitRequest).toBe(false)
    await ask("BCA")
    expect((await repo.dialogue(ctx)).state.actionIds).toEqual([actionId])
    expect((await allActions()).filter((action) => action.status === "pending")).toHaveLength(1)
    expect(executions).toBe(0)
  })

  test("pencarian duplikat membedakan buku, jenis, nominal, tanggal, rekening, dan transaksi terhapus", async () => {
    await seedDuplicate()
    expect(await repo.duplicate(ctx, candidate())).not.toBeNull()
    for (const change of [{ amount: "408001" }, { txDate: "2026-11-28" }, { walletId: mandiri }, { type: "income" }])
      expect(await repo.duplicate(ctx, { ...candidate(), ...change })).toBeNull()
    expect(await repo.duplicate(other, candidate())).toBeNull()
    await testDb.update(transactions).set({ deletedAt: new Date() }).where(eq(transactions.bookId, ctx.bookId))
    expect(await repo.duplicate(ctx, candidate())).toBeNull()
  })

  test("permintaan transaksi baru tidak memakai mata uang atau nota lama", async () => {
    reply = "Struk memakai CHF. Berapa nilai rupiahnya?"
    await ask("catat", [{ name: "swiss.jpg", text: "TOTAL CHF 54.50" }])
    reply = proposal()
    const answer = await ask("catat pengeluaran Rp408.000 dari BCA")
    expect(answer).not.toContain("mata uang asing")
    expect((await repo.dialogue(ctx)).state.attachments).toEqual([])
    expect((await repo.dialogue(ctx)).actions[0]?.status).toBe("pending")
  })
})
