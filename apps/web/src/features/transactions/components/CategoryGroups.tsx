import type { CategoryGroup, PlannedItem, TransactionListItem } from "@vynance/shared"
import { Money } from "@/components/Money"
import { PlannedRows } from "@/features/planned"
import { TransactionRow } from "./TransactionRow"

type CategoryGroupsProps = {
  groups: CategoryGroup<TransactionListItem>[]
  plannedItems: PlannedItem[]
  currentMonth: string
  onOpenPlanned: (item: PlannedItem) => void
  categoryName: (id: string) => string
  onOpen: (tx: TransactionListItem) => void
}

/** Mode Per kategori (PB-14): pagu, realisasi, rencana belum direalisasi, lalu transaksinya. */
export function CategoryGroups({
  groups,
  plannedItems,
  currentMonth,
  onOpenPlanned,
  categoryName,
  onOpen,
}: CategoryGroupsProps) {
  return (
    <div>
      {groups.map((g) => {
        const name = g.categoryId
          ? categoryName(g.categoryId)
          : g.kind === "income"
            ? "Penghasilan tanpa kategori"
            : g.kind === "expense"
              ? "Pengeluaran tanpa kategori"
              : "Transfer & aset"
        const pending = plannedItems.filter(
          (item) =>
            item.status !== "realized" &&
            item.categoryId === g.categoryId &&
            (item.sourceType === "income" ? "income" : "expense") === g.kind,
        )
        const budget = g.budget ?? 0n
        const realized = g.realized > budget ? budget : g.realized
        const remaining = budget > realized ? budget - realized : 0n
        const planned = g.planned > remaining ? remaining : g.planned
        const percent = (amount: bigint) => (budget > 0n ? Number((amount * 10000n) / budget) / 100 : 0)
        return (
          <section
            key={g.categoryId ?? `uncategorized:${g.kind}`}
            className="tx-group card cat-group-card"
            aria-label={name}
          >
            <header className="cat-group-header">
              <h3 className="group-head">
                <span>{name}</span>
                <Money
                  value={g.realized}
                  sign={g.kind === "income" ? "income" : g.kind === "expense" ? "expense" : "none"}
                />
              </h3>
              {g.kind !== "other" ? (
                <p className="row-sub cat-group-meta">
                  {g.budget !== null ? (
                    <span>
                      Anggaran <Money value={g.budget} short />
                    </span>
                  ) : null}
                  <span className="cat-meta-realized">
                    Realisasi <Money value={g.realized} short />
                  </span>
                  <span className="cat-meta-planned">
                    Rencana <Money value={g.planned} short />
                  </span>
                </p>
              ) : null}
              {g.kind !== "other" && g.budget !== null && g.budget > 0n ? (
                <>
                  <div
                    className="cat-progress"
                    role="img"
                    aria-label={`Realisasi ${g.realized} dan rencana belum direalisasi ${g.planned} dari anggaran ${g.budget}`}
                  >
                    <span className="cat-progress-realized" style={{ width: `${percent(realized)}%` }} />
                    <span className="cat-progress-planned" style={{ width: `${percent(planned)}%` }} />
                  </div>
                  {g.realized + g.planned > g.budget ? (
                    <p className="row-sub">
                      Melebihi anggaran <Money value={g.realized + g.planned - g.budget} short />
                    </p>
                  ) : null}
                </>
              ) : null}
            </header>
            {g.transactions.length > 0 || pending.length > 0 ? (
              <div className="plain-list">
                <PlannedRows items={pending} currentMonth={currentMonth} onOpen={onOpenPlanned} />
                {g.transactions.map((tx) => (
                  <TransactionRow key={tx.id} tx={tx} onOpen={() => onOpen(tx)} />
                ))}
              </div>
            ) : null}
          </section>
        )
      })}
    </div>
  )
}
