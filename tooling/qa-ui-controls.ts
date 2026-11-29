import { createHmac, randomBytes } from "node:crypto"
import { mkdir, writeFile } from "node:fs/promises"
import { chromium, expect } from "@playwright/test"
import { sessions, users } from "@vynance/db"
import { agendaLocalDate, formatMonth } from "@vynance/shared"
import { eq } from "drizzle-orm"
import { cleanupUsers, createTestBook, createTestUser, testDb } from "../apps/api/src/db/test-fixtures"
import { newId } from "../apps/api/src/lib/id"

const uid = newId(),
  out = "docs/qa/ui-controls"
await mkdir(out, { recursive: true })
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined
try {
  await createTestUser(uid, `ui-controls-${uid}@test.invalid`)
  const bookId = await createTestBook(uid, "Uji kontrol")
  await testDb.update(users).set({ name: "Yuan", onboardedAt: new Date(), lastBookId: bookId }).where(eq(users.id, uid))
  const token = randomBytes(32).toString("hex"),
    secret = process.env.AUTH_SECRET
  if (!secret) throw new Error("AUTH_SECRET required")
  await testDb.insert(sessions).values({ id: newId(), userId: uid, token, expiresAt: new Date(Date.now() + 3600000) })
  browser = await chromium.launch({ channel: "chrome", headless: true, timeout: 30000 })
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await context.addCookies([
    {
      name: "vynance.session_token",
      value: encodeURIComponent(`${token}.${createHmac("sha256", secret).update(token).digest("base64")}`),
      url: "http://localhost:12080",
      httpOnly: true,
      sameSite: "Lax",
    },
  ])
  const page = await context.newPage(),
    errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  const red = () =>
    page.evaluate(() => {
      const marker = document.createElement("span")
      marker.style.color = "var(--exp)"
      document.body.append(marker)
      const value = getComputedStyle(marker).color
      marker.remove()
      return value
    })
  await page.goto("http://localhost:12080/lainnya/asisten/pengaturan")
  const select = page.getByRole("combobox", { name: "Eksekusi semua aksi asisten", exact: true })
  await expect(select).toBeVisible()
  await select.selectOption("direct")
  await expect(select).toHaveValue("direct")
  await select.selectOption("confirm")
  // Exercise text that used to collide with native arrows on narrow viewports.
  await select.evaluate((el) => {
    const selected = (el as HTMLSelectElement).selectedOptions[0]
    if (selected) selected.textContent = "Konfirmasi semua perubahan terlebih dahulu sebelum menjalankan aksi"
  })
  for (const width of [320, 390])
    for (const theme of ["light", "dark"] as const) {
      await page.setViewportSize({ width, height: 844 })
      await page.emulateMedia({ colorScheme: theme })
      await select.evaluate((el) => el.scrollIntoView({ block: "center", inline: "nearest" }))
      const geometry = await select.evaluate((el) => {
        const field = el.getBoundingClientRect(),
          icon = el.parentElement?.querySelector("svg")?.getBoundingClientRect()
        return {
          gap: icon ? field.right - icon.right : 0,
          paddingRight: parseFloat(getComputedStyle(el).paddingRight),
          height: field.height,
          right: field.right,
          viewport: innerWidth,
        }
      })
      expect(geometry.gap).toBeGreaterThanOrEqual(15)
      expect(geometry.paddingRight).toBeGreaterThanOrEqual(52)
      expect(geometry.height).toBeGreaterThanOrEqual(48)
      expect(geometry.right).toBeLessThanOrEqual(geometry.viewport)
      await select
        .locator("..")
        .locator("..")
        .screenshot({ path: `${out}/select-${width}-${theme}.png` })
    }
  await page.emulateMedia({ forcedColors: "active" })
  await expect(select.locator("..").locator("svg")).toBeHidden()
  await page.emulateMedia({ forcedColors: "none", colorScheme: "light" })
  const date = agendaLocalDate(new Date(), "Asia/Jakarta")
  const response = await context.request.post(`http://localhost:12080/api/v1/books/${bookId}/agenda`, {
    data: { title: "Uji hapus agenda", date, time: "15:00" },
  })
  expect(response.status()).toBe(201)
  await page.goto("http://localhost:12080/agenda")
  await page.getByRole("button", { name: "Lihat agenda Uji hapus agenda", exact: true }).click()
  const details = page.getByRole("dialog", { name: "Detail agenda", exact: true })
  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme })
    await expect(details.getByRole("button", { name: "Hapus agenda", exact: true })).toHaveCSS("color", await red())
    await details.screenshot({ path: `${out}/delete-sheet-390-${theme}.png` })
  }
  await page.emulateMedia({ colorScheme: "light" })
  await details.getByRole("button", { name: "Ubah agenda", exact: true }).click()
  const edit = page.getByRole("dialog", { name: "Ubah agenda", exact: true })
  await expect(edit.getByRole("button", { name: "Hapus pengingat 60 menit sebelumnya", exact: true })).toHaveCSS(
    "color",
    await red(),
  )
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: "Pilih", exact: true }).click()
  await page.getByRole("checkbox").check()
  const bar = page.getByRole("complementary", { name: "Aksi agenda terpilih", exact: true })
  await expect(bar.getByRole("button", { name: "Hapus", exact: true })).toHaveCSS("color", await red())
  await page.screenshot({ path: `${out}/delete-bulk-390-light.png` })
  await page.goto("http://localhost:12080/lainnya/pengaturan")
  await expect(page.getByRole("button", { name: "Hapus akun", exact: true })).toHaveCSS("color", await red())
  const payslip = await context.request.post(`http://localhost:12080/api/v1/books/${bookId}/payslips`, {
    data: { period: date.slice(0, 7), gross: "5000000", deductions: "500000", net: "4500000" },
  })
  expect(payslip.ok()).toBe(true)
  await page.setViewportSize({ width: 320, height: 844 })
  await page.goto("http://localhost:12080/lainnya/slip-gaji")
  await expect(
    page.getByRole("button", { name: `Hapus slip ${formatMonth(date.slice(0, 7))}`, exact: true }).locator("svg"),
  ).toHaveCSS("color", await red())
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: `${out}/delete-payslip-320-light.png`, fullPage: true })
  expect(errors).toEqual([])
  await writeFile(
    `${out}/results.json`,
    JSON.stringify(
      {
        passed: true,
        widths: [320, 390],
        themes: ["light", "dark"],
        checks: [
          "native select changes values",
          "long option text retains 52px arrow space",
          "arrow is inset 16px",
          "48px input height",
          "high contrast native arrow fallback",
          "red delete sheet/bulk/chips/account",
        ],
        errors,
      },
      null,
      2,
    ),
  )
  console.log("Select spacing and delete action browser checks passed.")
} finally {
  await browser?.close()
  await testDb.delete(sessions).where(eq(sessions.userId, uid))
  await cleanupUsers([uid])
  await testDb.$client.end()
}
