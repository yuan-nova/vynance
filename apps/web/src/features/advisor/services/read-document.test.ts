import { expect, test } from "bun:test"
import { readChatDocument } from "./read-document"

test("gambar selalu melalui pembaca vision; kegagalan tidak beralih ke OCR lokal", async () => {
  const bitmapDescriptor = Object.getOwnPropertyDescriptor(globalThis, "createImageBitmap")
  const documentDescriptor = Object.getOwnPropertyDescriptor(globalThis, "document")
  let closed = 0
  Object.defineProperty(globalThis, "createImageBitmap", {
    configurable: true,
    value: async () => ({
      width: 2000,
      height: 1000,
      close: () => {
        closed++
      },
    }),
  })
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({ drawImage: () => undefined }),
        toDataURL: () => "data:image/jpeg;base64,AAAA",
      }),
    },
  })
  try {
    const file = new File(["image"], "struk.png")
    let sent = ""
    const extracted = await readChatDocument(file, async (image) => {
      sent = image
      return "Toko\nTotal Rp12.000"
    })
    expect(sent).toBe("data:image/jpeg;base64,AAAA")
    expect(extracted.text).toContain("Total Rp12.000")
    expect(closed).toBe(1)
    let failure: unknown
    try {
      await readChatDocument(file, async () => {
        throw new Error("Vision tidak tersedia")
      })
    } catch (error) {
      failure = error
    }
    expect(failure).toMatchObject({ message: "Vision tidak tersedia" })
    expect(closed).toBe(2)
    try {
      await readChatDocument(file)
    } catch (error) {
      failure = error
    }
    expect(failure).toMatchObject({ message: "Pembaca gambar AI belum tersedia. Coba lagi nanti." })
  } finally {
    if (bitmapDescriptor) Object.defineProperty(globalThis, "createImageBitmap", bitmapDescriptor)
    else Reflect.deleteProperty(globalThis, "createImageBitmap")
    if (documentDescriptor) Object.defineProperty(globalThis, "document", documentDescriptor)
    else Reflect.deleteProperty(globalThis, "document")
  }
})
