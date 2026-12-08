import { getRouteApi, useNavigate } from "@tanstack/react-router"
import { addMonths, formatMonth, monthOf } from "@vynance/shared"
import { useState } from "react"
import { Button, IconButton } from "@/components/Button"
import { Sheet } from "@/components/Sheet"
import { ErrorState, Skeleton } from "@/components/States"
import { TopBar } from "@/components/TopBar"
import { useActiveBook } from "@/features/books"
import { CategoryForm, useArchivedCategories, useCategories, useCreateCategory } from "@/features/categories"
import { PlanEditor, useCarryOver, useCopyPreviousPlan, useInvestmentTypes, usePlan } from "@/features/plans"
import { useAddAction } from "@/lib/hooks/useAddAction"
import { showSnackbar } from "@/lib/snackbar"

const route = getRouteApi("/_tabs/anggaran")

/** Anggaran (design/07-budget.svg, PB-04): rencana bulanan per bulan di URL. */
export function BudgetPage() {
  const navigate = useNavigate({ from: "/anggaran" })
  const { bulan } = route.useSearch()
  const month = bulan ?? monthOf(new Date())
  const bookId = useActiveBook()?.id ?? ""
  const plan = usePlan(bookId, month)
  const categories = useCategories(bookId, "expense")
  const archived = useArchivedCategories(bookId, "expense")
  const types = useInvestmentTypes(bookId)
  const carry = useCarryOver(bookId, month)
  const copy = useCopyPreviousPlan(bookId, month)
  const [actionsOpen, setActionsOpen] = useState(false)
  const [confirmCopy, setConfirmCopy] = useState(false)
  // Tombol Tambah di halaman ini menambah pos anggaran = kategori uang keluar baru.
  const createCategory = useCreateCategory(bookId)
  const [addingCategory, setAddingCategory] = useState(false)
  useAddAction("Tambah pos anggaran", () => setAddingCategory(true))
  const hasContent = Boolean(plan.data && (plan.data.version > 0 || plan.data.incomes.some((i) => !i.fromSource)))
  const runCopy = () =>
    copy.mutate(undefined, {
      onSuccess: () => {
        setConfirmCopy(false)
        setReload((n) => n + 1)
        showSnackbar(`Rencana ${formatMonth(addMonths(month, -1))} disalin ke bulan ini`)
      },
      onError: (e) => {
        setConfirmCopy(false)
        showSnackbar(e.message, { tone: "error" })
      },
    })
  // Dinaikkan saat konflik supaya editor dipasang ulang dengan data terbaru.
  const [reload, setReload] = useState(0)

  const ready = plan.data && categories.data && types.data
  return (
    <>
      <TopBar
        level={1}
        title="Anggaran"
        actions={
          <IconButton
            icon="more"
            label="Menu anggaran"
            aria-haspopup="dialog"
            aria-expanded={actionsOpen}
            onClick={() => setActionsOpen(true)}
          />
        }
      />
      <div className="month-nav">
        <IconButton
          icon="chev_l"
          label="Bulan sebelumnya"
          onClick={() => void navigate({ search: { bulan: addMonths(month, -1) } })}
        />
        <span className="month-label">{formatMonth(month)}</span>
        <IconButton
          icon="chev_r"
          label="Bulan berikutnya"
          onClick={() => void navigate({ search: { bulan: addMonths(month, 1) } })}
        />
      </div>
      <Sheet open={actionsOpen} title="Aksi anggaran" onClose={() => setActionsOpen(false)}>
        <p className="row-sub">{formatMonth(month)}</p>
        <div className="stack">
          <Button
            variant="soft"
            full
            icon="spark"
            disabled={!ready || carry.isPending || copy.isPending}
            onClick={() => {
              setActionsOpen(false)
              void navigate({ to: "/anggaran/wizard", search: { bulan: month } })
            }}
          >
            Susun dengan wizard 50/30/20
          </Button>
          <Button
            variant="ghost"
            full
            icon="list"
            disabled={!ready || carry.isPending}
            loading={copy.isPending}
            onClick={() => {
              setActionsOpen(false)
              hasContent ? setConfirmCopy(true) : runCopy()
            }}
          >
            Salin rencana bulan lalu
          </Button>
          <Button
            variant="ghost"
            full
            icon="repeat"
            disabled={!ready || copy.isPending}
            loading={carry.isPending}
            onClick={() => {
              setActionsOpen(false)
              carry.mutate(undefined, {
                onSuccess: () => {
                  setReload((n) => n + 1)
                  showSnackbar(`Sisa ${formatMonth(addMonths(month, -1))} dibawa ke bulan ini`)
                },
                onError: (e) => showSnackbar(e.message, { tone: "error" }),
              })
            }}
          >
            Bawa sisa bulan lalu
          </Button>
        </div>
      </Sheet>
      <Sheet
        open={confirmCopy}
        title="Timpa rencana bulan ini?"
        onClose={() => setConfirmCopy(false)}
        footer={
          <>
            <Button variant="destructive" full loading={copy.isPending} onClick={runCopy}>
              Ya, salin dan timpa
            </Button>
            <Button variant="ghost" full onClick={() => setConfirmCopy(false)}>
              Batal
            </Button>
          </>
        }
      >
        <p className="row-sub">
          Plafon, penghasilan khusus, dan semua alokasi {formatMonth(month)} diganti dengan isi{" "}
          {formatMonth(addMonths(month, -1))}. Sisa yang sudah dibawa ikut hilang.
        </p>
      </Sheet>
      <Sheet open={addingCategory} title="Tambah pos anggaran" onClose={() => setAddingCategory(false)}>
        <p className="row-sub">Kategori uang keluar baru muncul di Alokasi pengeluaran.</p>
        <CategoryForm
          kind="expense"
          pending={createCategory.isPending}
          onSubmit={(v, onError) =>
            createCategory.mutate(
              { ...v, kind: "expense" },
              {
                onSuccess: (c) => {
                  setAddingCategory(false)
                  showSnackbar(`Kategori ${c.name} ditambahkan ke anggaran`)
                },
                onError,
              },
            )
          }
        />
      </Sheet>
      {!ready && !plan.isError ? <Skeleton rows={4} height={88} /> : null}
      {plan.isError ? (
        <ErrorState message="Rencana gagal dimuat." onRetry={() => void plan.refetch()} retrying={plan.isFetching} />
      ) : null}
      {ready ? (
        <PlanEditor
          key={`${month}-${reload}`}
          bookId={bookId}
          plan={plan.data}
          categories={categories.data}
          archivedCategories={archived.data ?? []}
          investmentTypes={types.data}
          onConflict={() => {
            void plan.refetch().then(() => setReload((n) => n + 1))
          }}
        />
      ) : null}
    </>
  )
}
