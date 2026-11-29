import { container } from "@vynance/api/container"
import { createJobs, runJobsOnce } from "@vynance/api/jobs"

// Worker job terjadwal (TSD §9). Proses terpisah dari api; semua job idempoten.
// Agenda diperiksa tiap 30 detik; maintenance tetap tiap jam.

const requestedInterval = Number(Bun.env.WORKER_INTERVAL_MS ?? 30_000)
const interval =
  Number.isFinite(requestedInterval) && requestedInterval > 0
    ? Math.max(1000, Math.min(requestedInterval, 30_000))
    : 30_000
const jobs = createJobs(container)
let lastMaintenance = 0
const hourlyJobs = new Set(["subscription-reminders", "purge-deleted-books", "clean-invitations", "gold-price"])

let running = false
async function tick(): Promise<void> {
  // Jangan tumpuk putaran bila putaran sebelumnya belum selesai.
  if (running) return
  running = true
  try {
    const now = new Date()
    const maintenanceDue = now.getTime() - lastMaintenance >= 3600000
    await runJobsOnce(
      jobs.filter((job) => maintenanceDue || !hourlyJobs.has(job.name)),
      now,
    )
    if (maintenanceDue) lastMaintenance = now.getTime()
  } finally {
    running = false
  }
}

await tick()
setInterval(() => void tick(), interval)
