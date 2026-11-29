import { createHmac, randomBytes } from "node:crypto"
import { mkdir, writeFile } from "node:fs/promises"
import { chromium, expect } from "@playwright/test"
import { sessions, users } from "@vynance/db"
import { type Agenda, agendaInstant, agendaLocalDate } from "@vynance/shared"
import { eq } from "drizzle-orm"
import { cleanupUsers, createTestBook, createTestUser, testDb } from "../apps/api/src/db/test-fixtures"
import { newId } from "../apps/api/src/lib/id"

const out = "docs/qa/agenda"
await mkdir(out, { recursive: true })
const uid = newId()
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined
const errors: string[] = []
try {
  await createTestUser(uid, `agenda-browser-${uid}@test.invalid`)
  const bookId = await createTestBook(uid, "Agenda uji")
  await testDb.update(users).set({ onboardedAt: new Date(), lastBookId: bookId }).where(eq(users.id, uid))
  const token = randomBytes(32).toString("hex")
  await testDb.insert(sessions).values({ id: newId(), userId: uid, token, expiresAt: new Date(Date.now() + 3600000) })
  const secret = Bun.env.AUTH_SECRET
  if (!secret) throw new Error("AUTH_SECRET is required")
  const signed = encodeURIComponent(`${token}.${createHmac("sha256", secret).update(token).digest("base64")}`)
  browser = await chromium.launch({ channel: "chrome", headless: true, timeout: 30000 })
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true })
  await context.addCookies([
    { name: "vynance.session_token", value: signed, url: "http://localhost:12080", httpOnly: true, sameSite: "Lax" },
  ])
  const page = await context.newPage()
  page.on("pageerror", (e) => errors.push(e.message))
  await page.goto("http://localhost:12080/")
  await expect(page.getByRole("heading", { name: "Agenda hari ini", exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Tambah agenda", exact: true }).click()
  const form = page.getByRole("dialog", { name: "Tambah agenda", exact: true })
  await form.getByLabel("Judul agenda", { exact: true }).fill("Bayar utang ke Budi")
  await form.getByRole("radio", { name: "Utang", exact: true }).click()
  await form.getByLabel("Jam (opsional)", { exact: true }).fill("09:00")
  await expect(form.getByRole("button", { name: "Hapus pengingat 60 menit sebelumnya", exact: true })).toBeVisible()
  await form.getByRole("button", { name: "Simpan agenda", exact: true }).click()
  await expect(form).toHaveCount(0)
  const row = page.getByRole("article").filter({ hasText: "Bayar utang ke Budi" })
  await expect(row).toBeVisible()
  const downloading = page.waitForEvent("download")
  await row.getByRole("button", { name: "Tambahkan ke kalender", exact: true }).click()
  const download = await downloading
  await download.saveAs(`${out}/agenda.ics`)
  await row.getByRole("button").filter({ hasText: "Bayar utang ke Budi" }).click()
  const edit = page.getByRole("dialog", { name: "Ubah agenda", exact: true })
  await edit.getByLabel("Catatan (opsional)", { exact: true }).fill("Cicilan pertama")
  await edit.getByRole("button", { name: "Simpan agenda", exact: true }).click()
  await expect(row.getByText("Cicilan pertama", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Hari berikutnya", exact: true }).click()
  await expect(page.getByText("Belum ada agenda pada tanggal ini.", { exact: false })).toBeVisible()
  await page.getByRole("button", { name: "Kembali ke hari ini", exact: true }).click()
  await expect(row).toBeVisible()
  for (const width of [390, 360, 320, 768]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: `${out}/dashboard-${width}.png`, fullPage: true })
  }
  await page.emulateMedia({ colorScheme: "dark" })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: `${out}/dashboard-390-dark.png`, fullPage: true })
  await page.emulateMedia({ colorScheme: "light" })
  await page.setViewportSize({ width: 320, height: 844 })
  await page.getByRole("button", { name: "Tambah agenda", exact: true }).click()
  await expect(page.getByRole("dialog", { name: "Tambah agenda", exact: true })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await row.getByRole("button").filter({ hasText: "Bayar utang ke Budi" }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Hapus agenda", exact: true }).click()
  await page.getByRole("button", { name: "Urungkan", exact: true }).click()
  await expect(row).toBeVisible()
  await page.goto("http://localhost:12080/lainnya/pengaturan")
  const section = page.getByRole("region", { name: "Agenda dan pengingat", exact: true })
  await expect(section).toBeVisible()
  await section.getByLabel("Jam pengingat harian", { exact: true }).fill("06:30")
  await section.getByRole("button", { name: "Hapus pengingat 30 menit sebelumnya", exact: true }).click()
  await section.getByRole("button", { name: "Simpan pengaturan agenda", exact: true }).click()
  await page.reload()
  await expect(section.getByLabel("Jam pengingat harian", { exact: true })).toHaveValue("06:30")
  await expect(section.getByRole("button", { name: "Hapus pengingat 30 menit sebelumnya", exact: true })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await section.screenshot({ path: `${out}/settings-320.png` })
  // A browser-shaped subscription includes expirationTime; exercise serialization and
  // device enable/disable against the actual authenticated API without a push provider.
  await page.evaluate(() => {
    let enabled = false
    const subscription = {
      endpoint: "https://fcm.googleapis.com/fcm/send/agenda-browser-qa",
      toJSON: () => ({
        endpoint: "https://fcm.googleapis.com/fcm/send/agenda-browser-qa",
        expirationTime: null,
        keys: { p256dh: "A".repeat(87), auth: "A".repeat(22) },
      }),
      unsubscribe: async () => {
        enabled = false
        return true
      },
    }
    const registration = {
      pushManager: {
        getSubscription: async () => (enabled ? subscription : null),
        subscribe: async () => {
          enabled = true
          return subscription
        },
      },
    }
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        register: async () => registration,
        ready: Promise.resolve(registration),
        getRegistration: async () => registration,
      },
    })
    Object.defineProperty(Notification, "requestPermission", { configurable: true, value: async () => "granted" })
  })
  await section.getByRole("button", { name: "Aktifkan notifikasi di HP ini", exact: true }).click()
  await expect(section.getByRole("button", { name: "Matikan notifikasi di HP ini", exact: true })).toBeVisible()
  await section.getByRole("button", { name: "Matikan notifikasi di HP ini", exact: true }).click()
  await expect(section.getByRole("button", { name: "Aktifkan notifikasi di HP ini", exact: true })).toBeVisible()
  // Read through authenticated HTTP and confirm old agenda retains the original defaults.
  const date = agendaLocalDate(new Date(), "Asia/Jakarta")
  const response = await context.request.get(
    `http://localhost:12080/api/v1/books/${bookId}/agenda?from=${date}&to=${date}`,
  )
  const data = (await response.json()) as { data: { items: Agenda[] } }
  expect(data.data.items[0]?.offsets).toEqual([60, 30, 5])
  expect(data.data.items[0]?.kind).toBe("debt")
  expect(data.data.items[0]?.time).toBe("09:00")
  expect(agendaInstant(date, "09:00", "Asia/Jakarta").getTime()).toBeGreaterThan(0)
  expect(errors).toEqual([])
  await writeFile(
    `${out}/results.json`,
    JSON.stringify(
      {
        passed: true,
        widths: [390, 360, 320, 768],
        checks: [
          "create",
          "edit",
          "next/previous day",
          "calendar download",
          "delete/undo",
          "settings persistence",
          "defaults snapshot",
          "no horizontal overflow",
          "device enable/disable (simulated browser subscription)",
          "Escape closes form",
          "dark mode render",
        ],
        errors,
      },
      null,
      2,
    ),
  )
  console.log("Agenda browser checks passed (320, 360, 390 and 768px).")
} finally {
  await browser?.close()
  await testDb.delete(sessions).where(eq(sessions.userId, uid))
  await cleanupUsers([uid])
  await testDb.$client.end()
}
