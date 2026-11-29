import { expect, test } from "bun:test"

import { readAdvisorInstructions } from "./read-instructions"

test("impor TXT/MD mempertahankan isi teks UTF-8 untuk diedit", async () => {
  for (const name of ["instruksi.txt", "instruksi.MD"]) {
    const text = "# Preferensi\nGunakan penghasilan bersih — utamakan dana darurat."

    expect(await readAdvisorInstructions(new File([text], name))).toBe(text)
  }
})

test("impor menolak format salah, biner, kosong dan teks terlalu panjang tanpa memotongnya", async () => {
  for (const file of [
    new File(["teks"], "file.exe"),
    new File(["a\0b"], "file.txt"),
    new File(["  "], "file.md"),
    new File(["a".repeat(4001)], "file.txt"),
    new File(["a".repeat(16001)], "file.md"),
    new File([new Uint8Array([255, 254])], "file.txt"),
  ]) {
    let rejected = false

    try {
      await readAdvisorInstructions(file)
    } catch {
      rejected = true
    }

    expect(rejected).toBe(true)
  }
})
