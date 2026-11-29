/** Receipt values are foreign amounts until the user supplies an IDR amount or exchange rate. */
export function receiptNeedsRupiah(text: string, userInstructions: string): boolean {
  const foreign = /\b(?:CHF|USD|EUR|SGD|AUD|GBP|JPY|MYR|THB|CNY|HKD|KRW|SAR|AED)\b|[€£]/i.test(text)
  const rupiah = /(?:Rp\.?|IDR|rupiah)\s*\d|\d[\d., ]*\s*(?:rupiah|IDR)\b/i
  const rate = /\bkurs\s*(?:(?:CHF|USD|EUR|SGD|AUD|GBP|JPY|MYR|THB|CNY|HKD|KRW|SAR|AED)\s*)?(?:[=:]\s*)?\d/i
  return foreign && !rupiah.test(text) && !rupiah.test(userInstructions) && !rate.test(userInstructions)
}
