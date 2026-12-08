import {
  type Agenda,
  type AgendaBulkInput,
  agendaLocalDate,
  agendaStatus,
  type CreateAgendaInput,
  DEFAULT_AGENDA_SETTINGS,
  formatDate,
  monthDateRange,
} from "@vynance/shared"
import { useState } from "react"
import { Button, IconButton } from "@/components/Button"
import { Checkbox } from "@/components/Checkbox"
import { ChipGroup } from "@/components/ChipGroup"
import { Sheet } from "@/components/Sheet"
import { EmptyState, ErrorState, Skeleton } from "@/components/States"
import { TopBar } from "@/components/TopBar"
import { useAddAction } from "@/lib/hooks/useAddAction"
import { showSnackbar, snackbarStore } from "@/lib/snackbar"
import { useAgendaMutations, useAgendaRange, useAgendaSettings } from "../hooks/useAgenda"
import { AgendaCalendar } from "./AgendaCalendar"
import { AgendaDetailsSheet } from "./AgendaDetailsSheet"
import { AgendaForm } from "./AgendaForm"
import "./agenda.css"

type Props = {
  bookId: string
  bookName: string
  date?: string
  filter: "active" | "completed" | "cancelled" | "all"
  onDateChange: (date: string) => void
  onFilterChange: (filter: Props["filter"]) => void
  onBack: () => void
  onSettings: () => void
}
const kinds = { activity: "Kegiatan", bill: "Tagihan", debt: "Utang", receivable: "Piutang" }
const statusLabels = { active: "Terjadwal", completed: "Selesai", cancelled: "Dibatalkan" }
export function AgendaWorkspace({
  bookId,
  bookName,
  date: inputDate,
  filter,
  onDateChange,
  onFilterChange,
  onBack,
  onSettings,
}: Props) {
  const settings = useAgendaSettings(bookId)
  const today = agendaLocalDate(new Date(), settings.data?.timezone ?? DEFAULT_AGENDA_SETTINGS.timezone)
  const date = inputDate ?? today
  const range = monthDateRange(date.slice(0, 7))
  const q = useAgendaRange(bookId, range.from, range.to)
  const mutations = useAgendaMutations(bookId)
  const [details, setDetails] = useState<Agenda | null>(null)
  const [editor, setEditor] = useState<Agenda | "new" | null>(null)
  const [formVersion, setFormVersion] = useState(0)
  const [error, setError] = useState("")
  const [selecting, setSelecting] = useState(false)
  const context = `${date}:${filter}`
  const [selection, setSelection] = useState<{ context: string; ids: string[] }>({ context, ids: [] })
  const items = (q.data?.items ?? []).filter((a) => a.date === date && (filter === "all" || agendaStatus(a) === filter))
  const ids = selection.context === context ? selection.ids.filter((id) => items.some((a) => a.id === id)) : []
  const fail = (e: Error) => showSnackbar(e.message, { tone: "error" })
  const clear = () => {
    setSelecting(false)
    setSelection({ context, ids: [] })
  }
  const toggle = (id: string) =>
    setSelection({
      context,
      ids: ids.includes(id) ? ids.filter((x) => x !== id) : ids.length < 100 ? [...ids, id] : ids,
    })
  const openNew = () => {
    setError("")
    setFormVersion((v) => v + 1)
    setEditor("new")
  }
  // Tombol Tambah di navigasi bawah membuka Tambah agenda (keluar dari mode pilih dulu).
  useAddAction(
    "Tambah agenda",
    settings.data
      ? () => {
          clear()
          openNew()
        }
      : null,
  )
  const save = (input: CreateAgendaInput) => {
    const options = {
      onSuccess: () => {
        setEditor(null)
        showSnackbar("Agenda disimpan")
      },
      onError: (e: Error) => setError(e.message),
    }
    if (editor && editor !== "new") mutations.update.mutate({ id: editor.id, input }, options)
    else mutations.create.mutate(input, options)
  }
  const bulk = (action: AgendaBulkInput["action"]) => {
    const chosen = [...ids]
    if (!chosen.length) return
    mutations.bulk.mutate(
      { ids: chosen, action },
      {
        onSuccess: ({ affected }) => {
          clear()
          const text = action === "complete" ? "diselesaikan" : action === "cancel" ? "dibatalkan" : "dihapus"
          showSnackbar(
            `${affected} agenda ${text}`,
            action === "delete"
              ? { undo: () => mutations.bulk.mutate({ ids: chosen, action: "restore" }, { onError: fail }) }
              : {},
          )
        },
        onError: fail,
      },
    )
  }
  return (
    <div className={`agenda-workspace${selecting ? " agenda-workspace-selecting" : ""}`}>
      <TopBar
        level={2}
        title="Agenda"
        backLabel="Kembali ke Beranda"
        onBack={onBack}
        action={
          <>
            <IconButton icon="sliders" label="Pengaturan agenda" onClick={onSettings} />
            <IconButton icon="plus" label="Tambah agenda" onClick={openNew} disabled={!settings.data || selecting} />
          </>
        }
      />
      <p className="agenda-book-label">{bookName}</p>
      <AgendaCalendar
        date={date}
        today={today}
        items={q.data?.items ?? []}
        onChange={(value) => {
          clear()
          onDateChange(value)
        }}
      />
      <div className="agenda-filter">
        <ChipGroup
          label="Tampilkan agenda"
          value={filter}
          onChange={(value) => {
            clear()
            onFilterChange(value)
          }}
          options={[
            { value: "active", label: "Aktif" },
            { value: "completed", label: "Selesai" },
            { value: "cancelled", label: "Batal" },
            { value: "all", label: "Semua" },
          ]}
        />
      </div>
      <section className="section agenda-day-list" aria-labelledby="agenda-day-title">
        <div className="section-head">
          <div>
            <h2 className="h2" id="agenda-day-title">
              {date === today ? "Hari ini" : formatDate(date)}
            </h2>
            <p className="row-sub" aria-live="polite">
              {items.length} agenda
            </p>
          </div>
          <div className="agenda-day-list-actions">
            {date !== today ? (
              <Button
                variant="ghost"
                onClick={() => {
                  clear()
                  onDateChange(today)
                }}
              >
                Hari ini
              </Button>
            ) : null}
            {items.length ? (
              <Button
                variant="ghost"
                onClick={() => {
                  if (selecting) clear()
                  else {
                    const message = snackbarStore.get()
                    if (message) snackbarStore.dismiss(message.id)
                    setSelecting(true)
                  }
                }}
              >
                {selecting ? "Selesai memilih" : "Pilih"}
              </Button>
            ) : null}
          </div>
        </div>
        {selecting && items.length ? (
          <div className="agenda-select-all">
            <Button
              variant="ghost"
              disabled={mutations.bulk.isPending}
              onClick={() =>
                setSelection({
                  context,
                  ids: ids.length === Math.min(items.length, 100) ? [] : items.slice(0, 100).map((a) => a.id),
                })
              }
            >
              {ids.length === Math.min(items.length, 100) ? "Lepas semua" : "Pilih semua"}
            </Button>
            <span className="row-sub">Maksimal 100 agenda per tindakan</span>
          </div>
        ) : null}
        {q.isPending ? <Skeleton rows={3} /> : null}
        {q.isError ? (
          <ErrorState message="Agenda gagal dimuat." onRetry={() => void q.refetch()} retrying={q.isFetching} />
        ) : null}
        {settings.isError ? (
          <ErrorState
            message="Pengaturan agenda gagal dimuat."
            onRetry={() => void settings.refetch()}
            retrying={settings.isFetching}
          />
        ) : null}
        {q.data && !items.length ? (
          <EmptyState
            icon="cal"
            title={filter === "active" ? "Belum ada agenda" : "Tidak ada agenda yang cocok"}
            body={
              filter === "active"
                ? "Atur kegiatan dan pengingat keuangan kamu pada tanggal ini."
                : "Coba pilih tanggal atau status lain."
            }
            actionLabel={filter === "active" ? "Tambah agenda" : undefined}
            onAction={filter === "active" ? openNew : undefined}
          />
        ) : null}
        <div className="agenda-timeline">
          {items.map((a) => (
            <article
              key={a.id}
              className={`agenda-timeline-item${ids.includes(a.id) ? " agenda-timeline-selected" : ""}`}
            >
              {selecting ? (
                <Checkbox
                  label={`Pilih ${a.title}`}
                  checked={ids.includes(a.id)}
                  disabled={mutations.bulk.isPending || (!ids.includes(a.id) && ids.length >= 100)}
                  onChange={() => toggle(a.id)}
                />
              ) : (
                <div className="agenda-timeline-time">
                  <span>{a.time ?? "Sehari"}</span>
                  <span className="agenda-timeline-marker" aria-hidden="true" />
                </div>
              )}
              <button
                type="button"
                className={`agenda-timeline-card agenda-kind-${a.kind}`}
                aria-label={`${selecting ? "Pilih" : "Lihat agenda"} ${a.title}`}
                aria-pressed={selecting ? ids.includes(a.id) : undefined}
                disabled={mutations.bulk.isPending}
                onClick={() => (selecting ? toggle(a.id) : setDetails(a))}
              >
                <span className="agenda-timeline-title">{a.title}</span>
                <span className="agenda-timeline-meta">
                  {kinds[a.kind]}
                  {selecting ? ` · ${a.time ?? "Sepanjang hari"}` : ""}
                  {agendaStatus(a) !== "active" ? ` · ${statusLabels[agendaStatus(a)]}` : ""}
                </span>
                {a.note ? <span className="agenda-timeline-note">{a.note}</span> : null}
              </button>
            </article>
          ))}
        </div>
      </section>
      {selecting ? (
        <aside className="agenda-bulk-bar" aria-label="Aksi agenda terpilih">
          <div className="agenda-bulk-head">
            <strong aria-live="polite">{ids.length} dipilih</strong>
            <IconButton icon="close" label="Keluar dari pilihan" onClick={clear} disabled={mutations.bulk.isPending} />
          </div>
          <div className="agenda-bulk-actions">
            <Button
              variant="soft"
              icon="check"
              disabled={!ids.length || mutations.bulk.isPending}
              onClick={() => bulk("complete")}
            >
              Selesai
            </Button>
            <Button
              variant="soft"
              icon="close"
              disabled={!ids.length || mutations.bulk.isPending}
              onClick={() => bulk("cancel")}
            >
              Batal
            </Button>
            <Button
              variant="danger"
              icon="trash"
              disabled={!ids.length || mutations.bulk.isPending}
              onClick={() => bulk("delete")}
            >
              Hapus
            </Button>
          </div>
          {mutations.bulk.isPending ? (
            <p role="status" className="row-sub">
              Memperbarui agenda…
            </p>
          ) : null}
        </aside>
      ) : null}
      <AgendaDetailsSheet
        bookId={bookId}
        agenda={details}
        onClose={() => setDetails(null)}
        onEdit={(a) => {
          setDetails(null)
          setError("")
          setEditor(a)
        }}
      />
      <Sheet open={!!editor} title={editor === "new" ? "Tambah agenda" : "Ubah agenda"} onClose={() => setEditor(null)}>
        {editor && settings.data ? (
          <AgendaForm
            key={editor === "new" ? `new-${formVersion}` : editor.id}
            agenda={editor === "new" ? undefined : editor}
            date={date}
            settings={settings.data}
            pending={mutations.create.isPending || mutations.update.isPending}
            error={error}
            onSave={save}
          />
        ) : null}
      </Sheet>
    </div>
  )
}
