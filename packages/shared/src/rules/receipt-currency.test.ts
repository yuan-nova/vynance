import { expect, test } from "bun:test"
import { receiptNeedsRupiah } from "./receipt-currency"

test("struk Swiss meminta konversi, bukan menganggap CHF sebagai rupiah", () => {
  const receipt = "Berghotel Grosse Scheidegg\n30.07.2007\nTotal CHF 54.50\nEntspricht in Euro 36.33 EUR"
  expect(receiptNeedsRupiah(receipt, "catat ini")).toBe(true)
  expect(receiptNeedsRupiah(receipt, "catat dari Dompet Tunai")).toBe(true)
  expect(receiptNeedsRupiah(receipt, "catat Rp1.090.000 dari tunai")).toBe(false)
  expect(receiptNeedsRupiah(receipt, "pakai kurs 20000, rekening bank")).toBe(false)
  expect(receiptNeedsRupiah("Total Rp35000", "catat ini")).toBe(false)
})
