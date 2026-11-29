import { notificationText, type SendAgendaPush, type ServiceCtx } from "@vynance/shared"
import { logger } from "../../lib/logger"
import type { AdvisorAnalysisService } from "../advisor/advisor-analysis.service"
import type { FinancialPushRepository } from "./financial-push.repository"
import type { NotificationsRepository } from "./notifications.repository"

type Deps = {
  repo: FinancialPushRepository
  notifications: NotificationsRepository
  analysis: Pick<AdvisorAnalysisService, "get">
  send: SendAgendaPush | null
  newId: () => string
  now: () => Date
}
export class FinancialPushService {
  private scanAt = 0
  private cursor = ""
  constructor(private readonly d: Deps) {}
  async evaluate(ctx: ServiceCtx) {
    if (!(await this.d.notifications.alertsEnabled(ctx.bookId))) return
    const snapshot = await this.d.analysis.get(ctx)
    const warning = snapshot.importantWarning
    await this.d.notifications.resolveFinancialWarnings(ctx.bookId, warning?.key ?? null, this.d.now())
    if (warning)
      await this.d.notifications.financialWarning(
        ctx.bookId,
        warning.key,
        { date: warning.date, shortfall: warning.shortfall, severity: warning.severity },
        this.d.newId,
        this.d.now(),
      )
  }
  async chatWarning(ctx: ServiceCtx): Promise<string | null> {
    try {
      await this.evaluate(ctx)
      const row = await this.d.notifications.takeAdvisorWarning(ctx.bookId, ctx.userId, this.d.now())
      return row ? notificationText(row).body : null
    } catch (e) {
      logger.warn("pemeriksaan risiko keuangan tertunda", { error: e instanceof Error ? e.name : "unknown" })
      return null
    }
  }
  async run(now: Date): Promise<number> {
    // One page per tick avoids blocking reminders behind a scan of every book. Repeat a full scan every 15 minutes.
    if (this.cursor || now.getTime() >= this.scanAt) {
      const batch = await this.d.repo.activeBooks(this.cursor)
      for (const ctx of batch)
        try {
          await this.evaluate(ctx)
        } catch (e) {
          logger.warn("analisis risiko buku tertunda", { error: e instanceof Error ? e.name : "unknown" })
        }
      if (batch.length === 50) this.cursor = batch.at(-1)?.bookId ?? ""
      else {
        this.cursor = ""
        this.scanAt = now.getTime() + 15 * 60000
      }
    }
    const send = this.d.send
    if (!send) return 0
    let sent = 0
    const pending = await this.d.repo.pending(now, 10)
    for (let start = 0; start < pending.length; start += 5)
      await Promise.all(
        pending.slice(start, start + 5).map(async (row) => {
          if (!(await this.d.repo.claim(row, now))) return
          try {
            // No account, amount, category, book name or model-generated text is sent to a lock screen.
            const result = await send(row.subscription, {
              title: "Peringatan keuangan Vynance",
              body: "Ada pembaruan anggaran atau kesiapan pembayaran. Buka Vynance untuk melihat rinciannya.",
              tag: `finance-${row.bookId}`,
              url: `/notifikasi?buku=${row.bookId}`,
            })
            if (result === "expired") await this.d.repo.removeDevice(row.deviceId, row.userId)
            else {
              await this.d.repo.delivered(row.notificationId, row.deviceId, now)
              sent++
            }
          } catch (e) {
            logger.warn("push keuangan tertunda", { error: e instanceof Error ? e.name : "unknown" })
          }
        }),
      )
    return sent
  }
}
