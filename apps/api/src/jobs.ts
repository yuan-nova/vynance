import { logger } from "./lib/logger"
import type { AgendaService } from "./modules/agenda/agenda.service"
import type { MaintenanceService } from "./modules/maintenance/maintenance.service"
import type { FinancialPushService } from "./modules/notifications/financial-push.service"
import type { BillingService } from "./modules/subscriptions/billing.service"
import type { ZakatService } from "./modules/zakat/zakat.service"

// Daftar job worker (TSD §9). Dirakit dari service di container; worker tidak menyentuh db langsung.

type Job = { name: string; run: (now: Date) => Promise<number> }

export function createJobs(s: {
  financialPushService?: FinancialPushService
  agendaService: AgendaService
  maintenanceService: MaintenanceService
  billingService: BillingService
  zakatService: ZakatService
}): Job[] {
  const financial = s.financialPushService
  return [
    ...(financial ? [{ name: "financial-push", run: (now: Date) => financial.run(now) }] : []),
    { name: "agenda-reminders", run: (now) => s.agendaService.remind(now) },
    // Tagihan otomatis diganti rencana transaksi + Realisasi (PB-05 langkah 2, PB-13); pengingat H-3 tetap.
    { name: "subscription-reminders", run: (now) => s.billingService.remindUpcoming(now) },
    { name: "purge-deleted-books", run: (now) => s.maintenanceService.purgeDeletedBooks(now) },
    { name: "clean-invitations", run: (now) => s.maintenanceService.cleanInvitations(now) },
    // Harga emas tiap 6 jam (PB-08); service melewati bila data terakhir masih segar.
    { name: "gold-price", run: (now) => s.zakatService.refreshGold(now) },
  ]
}

/** Jalankan semua job sekali. Satu job gagal tidak menghentikan job lain. Log tanpa data pribadi. */
export async function runJobsOnce(jobs: Job[], now = new Date()): Promise<{ name: string; ok: boolean }[]> {
  const results: { name: string; ok: boolean }[] = []
  for (const job of jobs) {
    const started = performance.now()
    try {
      const count = await job.run(now)
      logger.info("job selesai", { job: job.name, count, ms: Math.round(performance.now() - started) })
      results.push({ name: job.name, ok: true })
    } catch (e) {
      logger.error("job gagal", { job: job.name, err: e instanceof Error ? e.name : "unknown" })
      results.push({ name: job.name, ok: false })
    }
  }
  return results
}
