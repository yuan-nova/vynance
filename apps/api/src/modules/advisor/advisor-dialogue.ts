import type { AdvisorDialogue } from "@vynance/shared"
import { z } from "zod"

const normalize = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[.,!?]/g, " ")
    .replace(/\s+/g, " ")
    .trim()

/** Only whole-message answers can advance server state; mixed instructions go through generation/output review. */
export function duplicateConsent(question: string): boolean {
  return /^(?:(?:iya|ya|benar|betul) )?(?:memang (?:double|dobel|duplikat|dua transaksi)|tetap catat(?: lagi| sebagai transaksi kedua)?|catat lagi|buat transaksi kedua|lanjut(?:kan)?|iya|ya|benar|betul)$/.test(
    normalize(question),
  )
}
export const cancelDialogue = (question: string) =>
  /^(?:batal|batalkan|jangan jadi|tidak jadi|tidak usah|cukup yang sudah ada)$/.test(normalize(question))
export const newDialogue = (question: string, attachments: number) =>
  attachments > 0 || /^(?:catat|cata|tambah(?:kan)?|buat|hapus)\b/.test(normalize(question))

const walletRows = z.array(z.object({ id: z.string(), name: z.string(), type: z.string().optional() }))
export function dialogueWallets(data: unknown) {
  const parsed = z.object({ wallets: z.union([walletRows, z.object({ wallets: walletRows })]) }).safeParse(data)
  return parsed.success ? (Array.isArray(parsed.data.wallets) ? parsed.data.wallets : parsed.data.wallets.wallets) : []
}
export function walletOptions(question: string, wallets: ReturnType<typeof dialogueWallets>) {
  const name = normalize(question)
    .replace(/^(?:pakai|gunakan|dari)(?: rekening)? /, "")
    .replace(/^rekening /, "")
  const exact = wallets.filter((wallet) => normalize(wallet.name) === name)
  const banks = wallets.filter((wallet) => wallet.type === "bank")
  const matches = name === "bank" && banks.length ? banks : exact
  return matches
}
export function walletAnswer(question: string, wallets: ReturnType<typeof dialogueWallets>) {
  const matches = walletOptions(question, wallets)
  return matches.length === 1 ? matches[0] : undefined
}
export function dialogueReminder(state: AdvisorDialogue): string {
  if (state.stage === "duplicate") return "Untuk nota tadi, apakah tetap ingin mencatatnya sebagai transaksi kedua?"
  if (state.stage === "ready")
    return "Draf sebelumnya tetap tersedia. Sebutkan perubahan yang kamu inginkan, atau gunakan tombol konfirmasi untuk menyimpan."
  if (state.stage === "collecting")
    return "Nota sebelumnya tetap tersedia. Sebutkan rincian yang ingin kamu lengkapi, misalnya rekening pembayaran."
  return ""
}
function canonical(value: unknown): unknown {
  if (typeof value === "bigint") return value.toString()
  if (Array.isArray(value)) return value.map(canonical)
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, item]) => [key, canonical(item)]),
    )
  return value
}
export const sameDrafts = (a: AdvisorDialogue["drafts"], b: AdvisorDialogue["drafts"]) =>
  JSON.stringify(canonical(a.map(({ name, args }) => ({ name, args })))) ===
  JSON.stringify(canonical(b.map(({ name, args }) => ({ name, args }))))
