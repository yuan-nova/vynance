import { mkdir, readFile } from "node:fs/promises"
import { chromium, expect } from "@playwright/test"

const output = "docs/qa/advisor-chat"
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ channel: "msedge", headless: true })
const errors: string[] = []
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
page.on("pageerror", (e) => {
  errors.push(e.message)
  console.log("PAGEERROR", e.message)
})
const files = new Map<string, { name: string; mime: string; text: string; bytes: Buffer }>()
let history: unknown[] = []
let privacy = false
const now = new Date().toISOString()
await page.route("**/api/v1/**", async (route) => {
  const request = route.request(),
    path = new URL(request.url()).pathname
  let data: unknown = {}
  if (path.endsWith("/advisor/files") && request.method() === "POST") {
    const parsed = await new Request(request.url(), {
      method: "POST",
      headers: request.headers(),
      body: request.postDataBuffer(),
    }).formData()
    const file = parsed.get("file") as File,
      text = String(parsed.get("text"))
    const id = "0".repeat(25) + String(files.size + 1)
    const payload = Buffer.from(await file.arrayBuffer())
    // Playwright omits binary multipart file bytes from intercepted postData.
    const bytes = payload.length ? payload : await readFile(`${output}/fixtures/${file.name}`)
    files.set(id, { name: file.name, mime: file.type, text, bytes })
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ data: { name: file.name, text, fileId: id, mime: file.type, size: bytes.length } }),
    })
  }
  if (path.includes("/advisor/files/")) {
    const id = path.split("/").pop() ?? "",
      file = files.get(id)
    return file
      ? route.fulfill({ status: 200, contentType: file.mime, body: file.bytes })
      : route.fulfill({ status: 404, body: "Not found" })
  }

  if (path === "/api/v1/me")
    data = {
      id: "qa",
      name: "QA",
      email: "qa@contoh.id",
      image: null,
      locale: "id",
      theme: "light",
      privacyMode: privacy,
      lastBookId: "book",
      onboardedAt: now,
    }
  else if (path === "/api/v1/books")
    data = [{ id: "book", name: "Buku uji", code: "123456", memberCount: 1, createdAt: now }]
  else if (path.endsWith("/consent")) data = { consentedAt: now }
  else if (path.endsWith("/history")) data = history
  else if (path.endsWith("/chat")) {
    const input = request.postDataJSON()
    history = [
      {
        id: "turn",
        question: input.question,
        answer:
          "**Pengeluaran makan siang** sudah siap ditinjau.\n\n### Rincian\n- Nominal: **Rp35.000**\n- Rekening: Dompet Tunai\n\nPeriksa rincian sebelum menyimpan.",
        attachments: input.attachments.map((a: { name: string }) => a.name),
        files: input.attachments,
        createdAt: now,
        actions: [
          {
            id: "action",
            name: "transactions.create",
            title: "Tambah transaksi",
            details: {
              type: "expense",
              amount: "35000",
              walletId: "Dompet Tunai",
              categoryId: "Makan & Minum",
              txDate: "2026-11-28",
            },
            status: "pending",
            error: null,
          },
        ],
      },
    ]
    return route.fulfill({ status: 200, contentType: "text/plain", body: "Jawaban siap" })
  } else if (path.includes("/actions/")) {
    const action = (history[0] as { actions: { status: string }[] }).actions[0]
    if (action) action.status = "done"
    data = history
  } else if (path.endsWith("/notifications")) data = { items: [], unread: 0 }
  else if (path.includes("/plans/"))
    data = {
      month: "2026-11",
      version: 1,
      spendingCap: "1000000",
      defaultWalletId: null,
      method: "custom",
      incomes: [],
      allocations: [],
      recordedIncome: "0",
      spentByCategory: {},
      updatedByName: null,
      updatedAt: null,
    }
  else if (path.endsWith("/categories") || path.endsWith("/investment-types")) data = []
  else if (path.endsWith("/transactions")) data = { data: [], nextCursor: null }
  return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data }) })
})
try {
  await page.goto("http://localhost:12080/anggaran?bulan=2026-11")
  await expect(page.getByRole("button", { name: "Salin rencana bulan lalu", exact: true })).toHaveCount(0)
  await page.getByRole("button", { name: "Menu anggaran", exact: true }).click()
  await expect(page.getByRole("dialog", { name: "Aksi anggaran" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Susun dengan wizard 50/30/20", exact: true })).toBeEnabled()
  await expect(page.getByRole("button", { name: "Bawa sisa bulan lalu", exact: true })).toBeEnabled()
  await page.screenshot({ path: `${output}/budget-actions-390-light.png`, fullPage: true, animations: "disabled" })
  await page.getByRole("button", { name: "Salin rencana bulan lalu", exact: true }).click()
  await expect(page.getByRole("dialog", { name: "Timpa rencana bulan ini?" })).toBeVisible()
  await expect(page.getByRole("dialog", { name: "Aksi anggaran" })).toHaveCount(0)
  await page.getByRole("button", { name: "Batal", exact: true }).click()
  await page.goto("http://localhost:12080/lainnya")
  const shortcut = page.getByRole("link", { name: "Buka chat AI" })
  await expect(shortcut).toBeVisible()
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 844 })
    const fab = await shortcut.boundingBox(),
      nav = await page.getByRole("navigation", { name: "Navigasi utama" }).boundingBox()
    expect(
      Boolean(
        fab &&
          nav &&
          fab.width >= 44 &&
          fab.height >= 44 &&
          fab.y + fab.height <= nav.y - 8 &&
          fab.x >= 0 &&
          fab.x + fab.width <= width,
      ),
    ).toBe(true)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: `${output}/chat-shortcut-390-light.png`, fullPage: true, animations: "disabled" })
  await page.getByRole("button", { name: "Catat transaksi", exact: true }).click()
  await expect(shortcut).toHaveCount(0)
  await page.getByRole("dialog").getByRole("button", { name: "Tutup", exact: true }).click()
  await shortcut.click()
  await expect(page).toHaveURL(/\/lainnya\/asisten$/)
  await expect(shortcut).toHaveCount(0)
  await expect(page.getByText("Apa yang ingin kamu bereskan?")).toBeVisible()
  await page.screenshot({ path: `${output}/empty-390-light.png`, fullPage: true })
  history = [{ id: "short", question: "halo", answer: "Halo!", attachments: [], createdAt: now, actions: [] }]
  await page.reload()
  for (const width of [320, 360, 390, 768]) {
    await page.setViewportSize({ width, height: 844 })
    const bubble = page.locator(".chat-user .advisor-q")
    await expect(bubble).toHaveText("halo")
    expect(
      await bubble.evaluate((element) => {
        const style = getComputedStyle(element)
        return (
          element.getBoundingClientRect().height <=
          parseFloat(style.lineHeight) + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + 1
        )
      }),
    ).toBe(true)
  }
  history = []
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()

  await expect(page.getByRole("checkbox", { name: /Baca gambar dengan AI/ })).toBeChecked()
  await page.getByRole("checkbox", { name: /Baca gambar dengan AI/ }).uncheck()
  await page.locator(".chat-suggestions").getByRole("button", { name: "Catat transaksi", exact: true }).click()
  await expect(page.getByLabel("Pesan untuk asisten")).toHaveValue(/Bantu saya/)
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "struk.txt", mimeType: "text/plain", buffer: Buffer.from("TOKO UJI\nTOTAL Rp35.000") })
  await expect(page.getByText("struk.txt", { exact: true })).toBeVisible()
  for (const extension of ["docx", "xlsx", "pdf", "png"]) {
    await page.locator('input[type="file"]').setInputFiles(`${output}/fixtures/receipt.${extension}`)
    await expect(page.getByText(`receipt.${extension}`, { exact: true })).toBeVisible({ timeout: 15000 })
  }
  await page.getByRole("button", { name: /struk.txt.*Preview/ }).click()
  await expect(page.getByRole("dialog").locator("pre")).toContainText("35.000")
  await expect(page.getByRole("link", { name: "Unduh berkas asli" })).toBeVisible()
  await page.getByRole("dialog").getByRole("button", { name: "Tutup", exact: true }).click()
  await page.getByLabel("Pesan untuk asisten").fill("Catat makan siang 35 ribu dari tunai")
  await page.getByRole("button", { name: "Kirim", exact: true }).click()
  await expect(page.getByRole("button", { name: "Konfirmasi", exact: true })).toBeVisible()
  await expect(page.locator(".chat-markdown strong").first()).toHaveText("Pengeluaran makan siang")
  await page.reload()
  await expect(page.getByText("Catat makan siang 35 ribu dari tunai", { exact: true })).toBeVisible()
  await page.screenshot({ path: `${output}/conversation-390-light.png`, fullPage: true })
  for (const extension of ["txt", "docx", "xlsx", "pdf", "png"]) {
    const name = extension === "txt" ? "struk.txt" : `receipt.${extension}`
    await page
      .locator(".chat-saved-files")
      .getByRole("button", { name: new RegExp(name) })
      .click()
    await expect(page.getByRole("dialog")).toBeVisible()
    await expect(page.getByRole("link", { name: "Unduh berkas asli" })).toBeVisible()
    if (extension === "png") {
      await expect(page.locator(".chat-image-preview")).toBeVisible()
      await expect
        .poll(() => page.locator(".chat-image-preview").evaluate((img: HTMLImageElement) => img.naturalWidth))
        .toBeGreaterThan(0)
      await page.screenshot({
        path: `${output}/attachment-image-390-light.png`,
        fullPage: true,
        animations: "disabled",
      })
    }
    if (extension === "pdf") {
      await expect(page.locator(".chat-pdf-preview canvas")).toBeVisible()
      await page.screenshot({ path: `${output}/attachment-pdf-390-light.png`, fullPage: true, animations: "disabled" })
    }
    await page.getByRole("dialog").getByRole("button", { name: "Tutup", exact: true }).click()
  }

  for (const width of [320, 360, 390, 768]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  }
  await page.getByRole("button", { name: "Konfirmasi", exact: true }).click()
  await expect(page.getByText("Berhasil disimpan", { exact: true })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: "dark" })
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"))
  await page.screenshot({ path: `${output}/confirmed-390-dark.png`, fullPage: true })
  privacy = true
  await page.reload()
  await expect(page.getByText(/Mode privasi aktif/)).toBeVisible()
  await expect(page.locator(".chat-workspace")).toHaveCount(0)
  expect(errors).toEqual([])
  console.log(
    "PASS: Markdown, suggestion, TXT/DOCX/XLSX/PDF/image OCR, reload, confirm, privacy, and no overflow at 320/360/390/768 px.",
  )
} finally {
  await browser.close()
}
