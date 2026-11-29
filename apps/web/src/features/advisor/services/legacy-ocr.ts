/** Legacy only: not used by active document or receipt flows. */
export async function legacyImageText(image: File | Blob) {
  const { createWorker } = await import("tesseract.js")
  const worker = await createWorker("ind+eng")
  try {
    return (await worker.recognize(image)).data.text
  } finally {
    await worker.terminate()
  }
}
