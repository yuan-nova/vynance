import type { Wallet } from "@vynance/shared"
import { Money } from "@/components/Money"

type OperationalBalanceCardProps = {
  wallets: Wallet[]
  /** Pengeluaran bulan ini per rekening; null saat belum dimuat. */
  expenseByWallet: Map<string, bigint> | null
}

type Line = { id: string; name: string; amount: bigint }

function Group({ title, lines, tone }: { title: string; lines: Line[]; tone: "ink" | "exp" }) {
  const total = lines.reduce((sum, l) => sum + l.amount, 0n)
  return (
    <div className="op-balance-group">
      <div className="op-balance-head">
        <span className="row-sub">{title}</span>
        <strong>
          <Money value={total} tone={tone === "ink" && total < 0n ? "exp" : tone} />
        </strong>
      </div>
      {lines.length > 0 ? (
        <ul className="op-balance-list">
          {lines.map((l) => (
            <li key={l.id}>
              <span>{l.name}</span>
              <Money value={l.amount} tone={tone === "ink" && l.amount < 0n ? "exp" : tone} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="row-sub op-balance-empty">Belum ada pengeluaran bulan ini.</p>
      )}
    </div>
  )
}

/**
 * Saldo operasional dan pengeluaran bulan ini, dipisah antara rekening operasional dan rekening lain,
 * masing-masing dengan rincian per rekening.
 */
export function OperationalBalanceCard({ wallets, expenseByWallet }: OperationalBalanceCardProps) {
  const active = wallets.filter((w) => !w.archivedAt)
  if (active.length === 0) return null
  const operational = active.filter((w) => w.operational)
  const expenseLines = (list: Wallet[]): Line[] =>
    list.map((w) => ({ id: w.id, name: w.name, amount: expenseByWallet?.get(w.id) ?? 0n })).filter((l) => l.amount > 0n)
  const opIds = new Set(operational.map((w) => w.id))
  // Rekening lain termasuk yang diarsipkan bila masih ada pengeluaran bulan ini.
  const others = wallets.filter((w) => !opIds.has(w.id))
  return (
    <section className="card op-balance" aria-label="Saldo dan pengeluaran per rekening">
      {operational.length > 0 ? (
        <Group
          title="Saldo operasional"
          tone="ink"
          lines={operational.map((w) => ({ id: w.id, name: w.name, amount: BigInt(w.balance) }))}
        />
      ) : (
        <p className="row-sub">
          Belum ada rekening operasional. Centang "Rekening operasional" di menu Rekening untuk melihat saldo
          operasionalmu.
        </p>
      )}
      {expenseByWallet ? (
        <>
          {operational.length > 0 ? (
            <Group title="Pengeluaran rekening operasional" tone="exp" lines={expenseLines(operational)} />
          ) : null}
          <Group
            title={operational.length > 0 ? "Pengeluaran rekening lain" : "Pengeluaran per rekening"}
            tone="exp"
            lines={expenseLines(others)}
          />
        </>
      ) : null}
    </section>
  )
}
