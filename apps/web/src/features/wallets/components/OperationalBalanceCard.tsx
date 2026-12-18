import type { Wallet } from "@vynance/shared"
import { Money } from "@/components/Money"

type OperationalBalanceCardProps = {
  wallets: Wallet[]
  /** Pengeluaran bulan ini per rekening; null saat belum dimuat. */
  expenseByWallet: Map<string, bigint> | null
}

/**
 * Saldo operasional: saldo tiap rekening operasional beserta totalnya, lalu pengeluaran bulan ini
 * dari tiap rekening lain (bukan operasional) secara terpisah, tidak digabung ke satu angka.
 */
export function OperationalBalanceCard({ wallets, expenseByWallet }: OperationalBalanceCardProps) {
  const operational = wallets.filter((w) => w.operational && !w.archivedAt)
  const others = expenseByWallet
    ? wallets
        .filter((w) => !w.operational)
        .map((w) => ({ wallet: w, amount: expenseByWallet.get(w.id) ?? 0n }))
        .filter((x) => x.amount > 0n)
    : []
  if (operational.length === 0) return null
  const total = operational.reduce((sum, w) => sum + BigInt(w.balance), 0n)
  return (
    <section className="card op-balance" aria-label="Saldo operasional">
      <div className="op-balance-head">
        <span className="row-sub">Saldo operasional</span>
        <strong>
          <Money value={total} tone={total < 0n ? "exp" : "ink"} />
        </strong>
      </div>
      <ul className="op-balance-list">
        {operational.map((w) => {
          const balance = BigInt(w.balance)
          return (
            <li key={w.id}>
              <span>{w.name}</span>
              <Money value={balance} tone={balance < 0n ? "exp" : "ink"} />
            </li>
          )
        })}
      </ul>
      {others.length > 0 ? (
        <>
          <div className="op-balance-head op-balance-foot">
            <span className="row-sub">Pengeluaran bulan ini dari rekening lain</span>
          </div>
          <ul className="op-balance-list op-balance-sublist">
            {others.map(({ wallet, amount }) => (
              <li key={wallet.id}>
                <span>{wallet.name}</span>
                <Money value={amount} tone="exp" />
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  )
}
