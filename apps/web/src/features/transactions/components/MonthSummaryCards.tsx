import { Link } from "@tanstack/react-router"
import type { MonthSummary } from "@vynance/shared"
import { Money } from "@/components/Money"

type MonthSummaryCardsProps = {
  month: string
  income: bigint | null
  expense: bigint | null
  /** null selama transaksi atau rencana belum termuat. */
  summary: MonthSummary | null
  /** undefined = anggaran belum termuat; null = plafon belum diisi. */
  spendingCap: bigint | null | undefined
  expenseBudget: bigint | null
}

/** Ringkasan bulan: masuk/keluar/sisa (realisasi dan dengan rencana), lalu pemakaian plafon pengeluaran. */
export function MonthSummaryCards({
  month,
  income,
  expense,
  summary,
  spendingCap,
  expenseBudget,
}: MonthSummaryCardsProps) {
  return (
    <>
      <section className="card month-summary" aria-label="Ringkasan bulan">
        <SummaryRow
          title="Realisasi"
          income={income}
          expense={expense}
          balance={income !== null && expense !== null ? income - expense : null}
        />
        <SummaryRow
          title="Realisasi + rencana"
          income={summary?.projectedIncome ?? null}
          expense={summary?.projectedExpense ?? null}
          balance={summary?.projectedBalance ?? null}
        />
      </section>
      {spendingCap === null || spendingCap === 0n ? (
        <section className="card cap-summary" aria-label="Plafon pengeluaran">
          <p className="row-title">Plafon pengeluaran belum diisi</p>
          <div className="cap-summary-line row-sub">
            <span>Total anggaran pengeluaran</span>
            <Money value={expenseBudget} />
          </div>
          <p className="row-sub">
            <Link to="/anggaran" search={{ bulan: month }}>
              Isi di Anggaran
            </Link>{" "}
            untuk melihat sisa plafon.
          </p>
        </section>
      ) : spendingCap !== undefined && expense !== null && summary ? (
        <CapSummary cap={spendingCap} budget={expenseBudget} realized={expense} planned={summary.plannedExpense} />
      ) : null}
    </>
  )
}

type SummaryRowProps = { title: string; income: bigint | null; expense: bigint | null; balance: bigint | null }

function SummaryRow({ title, income, expense, balance }: SummaryRowProps) {
  return (
    <div className="month-summary-row">
      <p className="row-title">{title}</p>
      <div className="month-summary-values">
        <div>
          <p className="row-sub">Masuk</p>
          <Money value={income} sign="income" tone="inc" short />
        </div>
        <div>
          <p className="row-sub">Keluar</p>
          <Money value={expense} sign="expense" tone="exp" short />
        </div>
        <div>
          <p className="row-sub">Sisa</p>
          <Money value={balance} tone={balance !== null && balance < 0n ? "exp" : "ink"} short />
        </div>
      </div>
    </div>
  )
}

function CapSummary({
  cap,
  budget,
  realized,
  planned,
}: {
  cap: bigint
  budget: bigint | null
  realized: bigint
  planned: bigint
}) {
  const total = realized + planned
  const percent = (v: bigint) => Number((v * 100n) / cap)
  // Bar berhenti di 100%; kelebihan dijelaskan lewat teks di bawahnya.
  const width = (v: bigint) => Number(((v > cap ? cap : v) * 10_000n) / cap) / 100
  const realizedWidth = width(realized)
  return (
    <section className="card cap-summary" aria-label="Plafon pengeluaran">
      <div className="cap-summary-line">
        <p className="row-title">Plafon pengeluaran</p>
        <Money value={cap} />
      </div>
      {budget !== null ? (
        <div className="cap-summary-rest cap-budget-comparison">
          <div className="cap-summary-line row-sub">
            <span>Total anggaran pengeluaran</span>
            <Money value={budget} />
          </div>
          <p className="row-sub">{percent(budget)}% dari plafon</p>
          <div className="cap-summary-line row-sub">
            <span>
              {budget > cap
                ? "Anggaran melebihi plafon"
                : budget === cap
                  ? "Anggaran sesuai plafon"
                  : "Plafon belum dialokasikan"}
            </span>
            {budget !== cap ? (
              <Money value={budget > cap ? budget - cap : cap - budget} tone={budget > cap ? "exp" : "ink"} />
            ) : null}
          </div>
        </div>
      ) : null}
      <div
        className="cat-progress"
        role="img"
        aria-label={`Realisasi ${percent(realized)}% dari plafon, dengan rencana ${percent(total)}%`}
      >
        <span className={`cap-realized${realized > cap ? " cap-over" : ""}`} style={{ width: `${realizedWidth}%` }} />
        <span
          className={`cap-planned${total > cap ? " cap-over" : ""}`}
          style={{ width: `${width(total) - realizedWidth}%` }}
        />
      </div>
      <div className="cap-summary-line row-sub">
        <span className="cap-legend cap-legend-realized">Realisasi pengeluaran · {percent(realized)}%</span>
        <Money value={realized} />
      </div>
      <div className="cap-summary-line row-sub">
        <span className="cap-legend cap-legend-planned">Rencana pengeluaran · {percent(planned)}%</span>
        <Money value={planned} />
      </div>
      <div className="cap-summary-rest">
        <CapRest label="dari realisasi" value={cap - realized} />
        <CapRest label="dengan rencana" value={cap - total} />
      </div>
    </section>
  )
}

function CapRest({ label, value }: { label: string; value: bigint }) {
  const over = value < 0n
  return (
    <div className="cap-summary-line">
      <span className="row-sub">
        {over ? "Lebih" : "Sisa"} {label}
      </span>
      <Money value={over ? -value : value} tone={over ? "exp" : "ink"} />
    </div>
  )
}
