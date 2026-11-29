import { readFile, writeFile } from "node:fs/promises"
import * as webpush from "web-push"

// Keep VAPID keys stable: rotating them invalidates existing browser subscriptions.
const path = ".env"
const content = await readFile(path, "utf8")
const hasPublic = /^VAPID_PUBLIC_KEY=.+$/m.test(content)
const hasPrivate = /^VAPID_PRIVATE_KEY=.+$/m.test(content)
if (hasPublic !== hasPrivate) throw new Error("Lengkapi pasangan VAPID yang sudah ada; kunci tidak diganti otomatis.")
if (hasPublic) {
  console.log("VAPID sudah dikonfigurasi; kunci dipertahankan.")
} else {
  const keys = webpush.generateVAPIDKeys()
  const cleaned = content.replace(/^VAPID_(?:PUBLIC_KEY|PRIVATE_KEY)=.*\r?\n?/gm, "")
  await writeFile(
    path,
    `${cleaned.trimEnd()}\nVAPID_PUBLIC_KEY=${keys.publicKey}\nVAPID_PRIVATE_KEY=${keys.privateKey}\n`,
    { mode: 0o600 },
  )
  console.log("Pasangan VAPID disimpan di .env. Tidak ada kunci yang dicetak.")
}
