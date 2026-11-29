import { parseRupiah } from "@vynance/shared"

/** Only literal total lines count as evidence; prose telling the AI to change totals does not. */
function receiptTotals(text: string): Set<string> {
  const totals = new Set<string>()
  for (const line of text.split(/\r?\n/)) {
    const clean = line.replace(/[|*_]/g, " ").trim()
    const match =
      /^(?:grand\s+total|total(?:\s+(?:belanja|bayar|amount))?|jumlah(?:\s+bayar)?|amount\s+(?:due|paid))\s*[:=-]?\s*(?:Rp\.?|IDR)?\s*([\d.,]+)\s*(?:Rp|IDR)?\s*$/i.exec(
        clean,
      )
    const amount = match ? parseRupiah(match[1] ?? "") : null
    if (amount !== null && amount > 0n) totals.add(amount.toString())
  }
  return totals
}
function explicitUserAmounts(instructions: string): Set<string> {
  const amounts = new Set<string>()
  for (const match of instructions.matchAll(/(?:Rp\.?|IDR)\s*([\d.,]+)|([\d.,]+)\s*(?:rupiah|IDR)\b/gi)) {
    if (/^(?:ribu|rb|juta|jt)\b/i.test(instructions.slice(match.index + match[0].length).trimStart())) continue
    const amount = parseRupiah(match[1] ?? match[2] ?? "")
    if (amount !== null) amounts.add(amount.toString())
  }
  for (const match of instructions.matchAll(/(?<![\d.,])(\d+(?:[.,]\d+)?)\s*(ribu|rb|juta|jt)\b/gi)) {
    const factor = /^(juta|jt)$/i.test(match[2] ?? "") ? 1_000_000n : 1000n
    const [whole = "0", fraction = ""] = (match[1] ?? "").replace(",", ".").split(".")
    const scale = 10n ** BigInt(fraction.length)
    const numerator = BigInt(whole) * scale + BigInt(fraction || "0")
    const scaled = numerator * factor
    if (scaled > 0n && scaled % scale === 0n) amounts.add((scaled / scale).toString())
  }
  for (const match of instructions.matchAll(
    /\b(?:catat|pakai|gunakan|nominal(?:nya)?|sebesar)\s+(?:(?:pengeluaran|pemasukan|transaksi|nominal)\s+)?([\d.,]+)/gi,
  )) {
    if (/^(?:ribu|rb|juta|jt)\b/i.test(instructions.slice(match.index + match[0].length).trimStart())) continue
    const amount = parseRupiah(match[1] ?? "")
    if (amount !== null) amounts.add(amount.toString())
  }
  for (const line of instructions.split("\n"))
    if (/^\s*\d{1,13}\s*$/.test(line)) amounts.add(BigInt(line.trim()).toString())
  return amounts
}
export function receiptProposalMismatch(
  text: string,
  userInstructions: string,
  proposals: { name: string; args: Record<string, unknown> }[],
): boolean {
  const totals = receiptTotals(text)
  if (!totals.size) return false
  const explicit = explicitUserAmounts(userInstructions)
  return proposals.some((proposal) => {
    if (!["transactions.create", "transactions.update", "planned.realize"].includes(proposal.name)) return false
    const input = proposal.args.input && typeof proposal.args.input === "object" ? proposal.args.input : proposal.args
    if (!("amount" in input) || typeof input.amount !== "string" || !/^\d+$/.test(input.amount)) return false
    const amount = BigInt(input.amount).toString()
    if (explicit.has(amount)) return false
    return totals.size !== 1 || !totals.has(amount)
  })
}
