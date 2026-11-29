/** Legacy only, unused. OCR di perangkat (ADR 0004): gambar tidak pernah keluar dari ponsel; hanya baris yang dipilih yang dikirim. */
export async function legacyReceiptOcr(file: File, onProgress: (p: number) => void): Promise<string> {
  const { createWorker } = await import("tesseract.js")
  const worker = await createWorker("ind+eng", 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === "recognizing text") onProgress(m.progress)
    },
  })
  try {
    return (await worker.recognize(file)).data.text
  } finally {
    await worker.terminate()
  }
}
