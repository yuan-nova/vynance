/** Local import only: never sends the source file to the server or an AI provider. */
export async function readAdvisorInstructions(file: File): Promise<string> {
  if (!/\.(txt|md)$/i.test(file.name)) throw new Error("Gunakan berkas TXT atau MD.")
  if (file.size > 16000) throw new Error("Berkas terlalu besar. Instruksi maksimal 4.000 karakter.")
  let text: string
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer())
  } catch {
    throw new Error("Berkas tidak bisa dibaca. Simpan sebagai teks UTF-8 lalu coba lagi.")
  }
  if (text.includes("\0")) throw new Error("Berkas harus berisi teks biasa.")
  if (!text.trim()) throw new Error("Berkas masih kosong.")
  if (text.length > 4000) throw new Error("Instruksi maksimal 4.000 karakter. Ringkas isi berkas lalu coba lagi.")
  return text
}
