import { createHmac, randomBytes } from "node:crypto"
import { mkdir, writeFile } from "node:fs/promises"
import { chromium, expect } from "@playwright/test"
import { sessions, users } from "@vynance/db"
import { type Agenda, agendaLocalDate, formatMonth, shiftAgendaDate } from "@vynance/shared"
import { eq } from "drizzle-orm"
import { cleanupUsers, createTestBook, createTestUser, testDb } from "../apps/api/src/db/test-fixtures"
import { newId } from "../apps/api/src/lib/id"

const out = "docs/qa/agenda-layout",
  uid = newId()
await mkdir(out, { recursive: true })
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined
const errors: string[] = []
try {
  await createTestUser(uid, `agenda-layout-${uid}@test.invalid`)
  const bookId = await createTestBook(uid, "Agenda pribadi")
  await testDb.update(users).set({ name: "Yuan", onboardedAt: new Date(), lastBookId: bookId }).where(eq(users.id, uid))
  const token = randomBytes(32).toString("hex")
  await testDb.insert(sessions).values({ id: newId(), userId: uid, token, expiresAt: new Date(Date.now() + 3600000) })
  const secret = process.env.AUTH_SECRET
  if (!secret) throw new Error("AUTH_SECRET required")
  const signed = encodeURIComponent(`${token}.${createHmac("sha256", secret).update(token).digest("base64")}`)
  browser = await chromium.launch({ channel: "chrome", headless: true, timeout: 30000 })
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true })
  await context.addCookies([
    { name: "vynance.session_token", value: signed, url: "http://localhost:12080", httpOnly: true, sameSite: "Lax" },
  ])
  const date = agendaLocalDate(new Date(), "Asia/Jakarta")
  const url = `http://localhost:12080/api/v1/books/${bookId}/agenda`
  for (let i = 0; i < 12; i++) {
    const response = await context.request.post(url, {
      data: {
        title:
          ["Rapat rencana bulanan", "Bayar cicilan motor", "Tagih piutang Andi", "Periksa tagihan listrik"][i % 4] +
          (i >= 4 ? ` ${i + 1}` : ""),
        date,
        time: `${String(8 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`,
        kind: ["activity", "debt", "receivable", "bill"][i % 4],
        note: i === 0 ? "Bawa laporan dan catatan rapat." : "",
      },
    })
    expect(response.status()).toBe(201)
  }
  const page = await context.newPage()
  page.on("pageerror", (e) => errors.push(e.message))
  await page.goto("http://localhost:12080/")
  const overview = page.getByRole("region", { name: "Agenda hari ini", exact: true })
  await expect(overview).toBeVisible()
  await expect(page.getByRole("button", { name: "Tambah agenda", exact: true })).toHaveCount(0)
  await expect(overview.getByRole("button", { name: "Tambahkan ke kalender", exact: true })).toHaveCount(0)
  expect(await overview.evaluate((el) => el.getBoundingClientRect().height)).toBeLessThan(330)
  expect(await page.locator(".agenda-card-rail").evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  expect(await page.locator(".agenda-date-strip").evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  const tomorrow = shiftAgendaDate(date, 1)
  const dateLabel = (value: string) =>
    new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeZone: "UTC" }).format(new Date(`${value}T12:00:00Z`))
  await page
    .getByRole("navigation", { name: "Pilih tanggal agenda", exact: true })
    .getByRole("button", { name: dateLabel(tomorrow), exact: true })
    .click()
  await expect(page.getByText("Tidak ada agenda terjadwal pada tanggal ini.", { exact: true })).toBeVisible()
  await page
    .getByRole("navigation", { name: "Pilih tanggal agenda", exact: true })
    .getByRole("button", { name: dateLabel(date), exact: true })
    .click()
  await page.getByRole("button", { name: "Geser agenda ke kanan", exact: true }).click()
  await expect.poll(() => page.locator(".agenda-card-rail").evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)
  await page.getByRole("button", { name: "Geser agenda ke kiri", exact: true }).click()
  for (const width of [390, 320, 360, 768]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: `${out}/dashboard-${width}-light.png`, fullPage: true })
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: "dark" })
  await page.screenshot({ path: `${out}/dashboard-390-dark.png`, fullPage: true })
  await page.emulateMedia({ colorScheme: "light" })
  await overview.getByRole("button", { name: "Lihat agenda Rapat rencana bulanan", exact: true }).click()
  const details = page.getByRole("dialog", { name: "Detail agenda", exact: true })
  await expect(details.getByRole("button", { name: "Batalkan agenda", exact: true })).toBeVisible()
  await expect(details.getByRole("button", { name: "Ubah agenda", exact: true })).toHaveCount(0)
  await details.screenshot({ path: `${out}/dashboard-actions-390-light.png` })
  const downloadPromise = page.waitForEvent("download")
  await details.getByRole("button", { name: "Tambahkan ke kalender", exact: true }).click()
  await (await downloadPromise).saveAs(`${out}/agenda.ics`)
  await details.getByRole("button", { name: "Batalkan agenda", exact: true }).click()
  await expect(details).toHaveCount(0)
  await expect(overview.getByRole("button", { name: "Lihat agenda Rapat rencana bulanan", exact: true })).toHaveCount(0)
  await page.getByRole("button", { name: "Buka agenda", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Agenda", exact: true })).toBeVisible()
  await expect(page.getByRole("heading", { name: formatMonth(date.slice(0, 7)), exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Bulan sebelumnya", exact: true }).click()
  await page.getByRole("button", { name: "Bulan berikutnya", exact: true }).click()
  const calendar = page.getByRole("region", { name: "Kalender agenda", exact: true })
  await calendar.locator('[aria-pressed="true"]').focus()
  await page.keyboard.press("ArrowLeft")
  await expect(calendar.locator('[aria-pressed="true"]')).toBeFocused()
  await page.keyboard.press("ArrowRight")
  await page.getByRole("button", { name: "Tambah agenda", exact: true }).click()
  const create = page.getByRole("dialog", { name: "Tambah agenda", exact: true })
  await create.getByLabel("Judul agenda", { exact: true }).fill("Agenda baru dari menu")
  await create.getByLabel("Jam (opsional)", { exact: true }).fill("15:00")
  await create.getByRole("button", { name: "Simpan agenda", exact: true }).click()
  await expect(create).toHaveCount(0)
  await page.getByRole("button", { name: "Lihat agenda Agenda baru dari menu", exact: true }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Ubah agenda", exact: true }).click()
  const edit = page.getByRole("dialog", { name: "Ubah agenda", exact: true })
  await edit.getByLabel("Catatan (opsional)", { exact: true }).fill("Baris pertama\nBaris kedua")
  await edit.getByRole("button", { name: "Simpan agenda", exact: true }).click()
  await expect(edit).toHaveCount(0)
  // Complete, cancel, and delete more than one item through the actual bulk endpoint.
  const bulkBar = page.getByRole("complementary", { name: "Aksi agenda terpilih", exact: true })
  for (const action of ["Selesai", "Batal"]) {
    await page.getByRole("button", { name: "Pilih", exact: true }).click()
    await page.getByRole("checkbox").nth(0).check()
    await page.getByRole("checkbox").nth(1).check()
    if (action === "Selesai") await page.screenshot({ path: `${out}/bulk-390-light.png`, fullPage: true })
    await bulkBar.getByRole("button", { name: action, exact: true }).click()
    await expect(bulkBar).toHaveCount(0)
  }
  await page.getByRole("radio", { name: "Selesai", exact: true }).click()
  await expect(page.locator(".agenda-timeline-item")).toHaveCount(2)
  await page.getByRole("radio", { name: "Batal", exact: true }).click()
  await expect(page.locator(".agenda-timeline-item")).toHaveCount(3)
  await page.getByRole("button", { name: "Pilih", exact: true }).click()
  await page.getByRole("button", { name: "Pilih semua", exact: true }).click()
  await bulkBar.getByRole("button", { name: "Hapus", exact: true }).click()
  await expect(page.locator(".agenda-timeline-item")).toHaveCount(0)
  await page.getByRole("button", { name: "Urungkan", exact: true }).click()
  await expect(page.locator(".agenda-timeline-item")).toHaveCount(3)
  await page.getByRole("radio", { name: "Aktif", exact: true }).click()
  for (const width of [390, 320, 360, 768]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: `${out}/agenda-${width}-light.png`, fullPage: true })
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: "dark" })
  await page.screenshot({ path: `${out}/agenda-390-dark.png`, fullPage: true })
  await page.emulateMedia({ colorScheme: "light" })
  const result = await context.request.get(`${url}?from=${date}&to=${date}`)
  const data = (await result.json()) as { data: { items: Agenda[] } }
  expect(data.data.items.filter((a) => a.completed)).toHaveLength(2)
  expect(data.data.items.filter((a) => a.cancelled)).toHaveLength(3)
  expect(data.data.items.find((a) => a.title === "Agenda baru dari menu")?.note).toBe("Baris pertama\nBaris kedua")
  await page.goto("http://localhost:12080/lainnya")
  await expect(page.getByRole("link", { name: "Agenda", exact: true })).toBeVisible()
  expect(errors).toEqual([])
  await writeFile(
    `${out}/results.json`,
    JSON.stringify(
      {
        passed: true,
        widths: [320, 360, 390, 768],
        themes: ["light", "dark"],
        checks: [
          "dashboard fixed height with 12 agendas",
          "horizontal cards and dates",
          "no dashboard create or inline actions",
          "bottom sheet calendar/cancel",
          "calendar shortcut and More menu",
          "dedicated create/edit",
          "bulk complete/cancel/delete/undo",
          "status persistence",
          "no horizontal page overflow",
        ],
        errors,
      },
      null,
      2,
    ),
  )
  console.log("Agenda layout and bulk browser checks passed.")
} finally {
  await browser?.close()
  await testDb.delete(sessions).where(eq(sessions.userId, uid))
  await cleanupUsers([uid])
  await testDb.$client.end()
}
