import type { AdvisorAttachment } from "@vynance/shared"

const MAX_FILE = 10 * 1024 * 1024
const MAX_TEXT = 60000
// Read ZIP central directory sizes before document libraries expand DOCX/XLSX.
function checkArchive(data: ArrayBuffer) {
  const view = new DataView(data)
  let total = 0,
    count = 0
  for (let i = 0; i + 46 <= view.byteLength; i++) {
    if (view.getUint32(i, true) !== 0x02014b50) continue
    total += view.getUint32(i + 24, true)
    count++
    if (total > 40 * 1024 * 1024 || count > 2000)
      throw new Error("Dokumen terlalu besar setelah dibuka. Pilih dokumen yang lebih kecil.")
    i += 45 + view.getUint16(i + 28, true) + view.getUint16(i + 30, true) + view.getUint16(i + 32, true)
  }
}
async function imageText(image: File | Blob, ai?: (data: string) => Promise<string>) {
  if (ai) {
    const bitmap = await createImageBitmap(image)
    try {
      const ratio = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height))
      const canvas = document.createElement("canvas")
      canvas.width = Math.round(bitmap.width * ratio)
      canvas.height = Math.round(bitmap.height * ratio)
      const context = canvas.getContext("2d")
      if (!context) throw new Error("Gambar gagal disiapkan. Coba lagi.")
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      return ai(canvas.toDataURL("image/jpeg", 0.85))
    } finally {
      bitmap.close()
    }
  }
  throw new Error("Pembaca gambar AI belum tersedia. Coba lagi nanti.")
}

export async function readChatDocument(
  file: File,
  ai?: (image: string) => Promise<string>,
): Promise<AdvisorAttachment> {
  if (file.size > MAX_FILE) throw new Error("Ukuran maksimal 10 MB per berkas.")
  const extension = file.name.split(".").pop()?.toLowerCase() ?? ""
  let text = ""
  if (["png", "jpg", "jpeg", "webp", "bmp"].includes(extension)) text = await imageText(file, ai)
  else if (extension === "pdf") {
    const [pdfjs, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")])
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default
    const doc = await pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise
    try {
      if (doc.numPages > 20) throw new Error("PDF maksimal 20 halaman. Pisahkan dokumen lebih dahulu.")
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i)
        const content = await page.getTextContent()
        let part = content.items.map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "")).join("")
        if (part.trim().length < 15) {
          const viewport = page.getViewport({ scale: 1.5 }),
            canvas = document.createElement("canvas")
          canvas.width = viewport.width
          canvas.height = viewport.height
          const context = canvas.getContext("2d")
          if (!context) throw new Error("Halaman PDF gagal dibaca.")
          await page.render({ canvasContext: context, viewport }).promise
          const blob = await new Promise<Blob>((resolve, reject) =>
            canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Gambar PDF gagal dibuat.")))),
          )
          part = await imageText(blob, ai)
          canvas.width = 0
          canvas.height = 0
        }
        text += `\nHalaman ${i}\n${part}`
        if (text.length > MAX_TEXT) throw new Error("Isi dokumen terlalu panjang. Pilih bagian yang ingin dianalisis.")
      }
    } finally {
      await doc.destroy()
    }
  } else if (extension === "docx") {
    const data = await file.arrayBuffer()
    checkArchive(data)
    const mammoth = await import("mammoth")
    text = (await mammoth.extractRawText({ arrayBuffer: data })).value
  } else if (extension === "xlsx") {
    const data = await file.arrayBuffer()
    checkArchive(data)
    const ExcelJS = await import("exceljs")
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(data)
    const rows: string[] = []
    workbook.eachSheet((sheet) => {
      rows.push(`Lembar: ${sheet.name}`)
      sheet.eachRow((row) => {
        rows.push(
          Array.isArray(row.values)
            ? row.values
                .slice(1)
                .map((cell) => (typeof cell === "object" && cell !== null ? JSON.stringify(cell) : String(cell ?? "")))
                .join(" | ")
            : "",
        )
        if (rows.join("\n").length > MAX_TEXT)
          throw new Error("Isi spreadsheet terlalu panjang. Pilih lembar yang lebih kecil.")
      })
    })
    text = rows.join("\n")
  } else if (["txt", "csv", "tsv", "md", "json", "xml", "log", "yaml", "yml"].includes(extension))
    text = await file.text()
  else
    throw new Error(
      "Format belum didukung. Gunakan gambar, PDF, DOCX, XLSX, CSV, atau TXT. Ubah DOC/XLS lama ke DOCX/XLSX terlebih dahulu.",
    )
  if (!text.trim()) throw new Error("Teks belum terbaca. Coba foto yang lebih jelas.")
  if (text.length > MAX_TEXT) throw new Error("Isi dokumen terlalu panjang. Pilih bagian yang ingin dianalisis.")
  return { name: file.name.slice(0, 180), text }
}
