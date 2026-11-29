import { type Agenda, agendaLocalDate, type CreateAgendaInput, DEFAULT_AGENDA_SETTINGS } from "@vynance/shared"
import { useState } from "react"
import { Button, IconButton } from "@/components/Button"
import { Sheet } from "@/components/Sheet"
import { ErrorState, Skeleton } from "@/components/States"
import { TextField } from "@/components/TextField"
import { showSnackbar } from "@/lib/snackbar"
import { downloadAgenda, useAgenda, useAgendaMutations, useAgendaSettings } from "../hooks/useAgenda"
import { AgendaForm } from "./AgendaForm"
import "./agenda.css"

const labels = { activity: "Kegiatan", bill: "Tagihan", debt: "Utang", receivable: "Piutang" }
export function AgendaCard({
  bookId,
  initialDate,
  bookName,
}: {
  bookId: string
  initialDate?: string
  bookName?: string
}) {
  const settings = useAgendaSettings(bookId)
  const timezone = settings.data?.timezone ?? DEFAULT_AGENDA_SETTINGS.timezone
  const today = agendaLocalDate(new Date(), timezone)
  const [selected, setSelected] = useState<string | null>(initialDate ?? null)
  const date = selected ?? today
  const q = useAgenda(bookId, date)
  const mutations = useAgendaMutations(bookId)
  const [editing, setEditing] = useState<Agenda | "new" | null>(null)
  const [error, setError] = useState("")
  const move = (direction: number) => {
    const next = new Date(`${date}T12:00:00Z`)
    next.setUTCDate(next.getUTCDate() + direction)
    setSelected(next.toISOString().slice(0, 10))
  }
  const save = (input: CreateAgendaInput) => {
    const options = {
      onSuccess: () => {
        setEditing(null)
        showSnackbar("Agenda disimpan")
      },
      onError: (e: Error) => setError(e.message),
    }
    if (editing && editing !== "new") mutations.update.mutate({ id: editing.id, input }, options)
    else mutations.create.mutate(input, options)
  }
  const fail = (e: Error) => showSnackbar(e.message)
  return (
    <section className="section" aria-labelledby="home-agenda">
      <div className="section-head">
        <h2 id="home-agenda" className="h2">
          {date === today ? "Agenda hari ini" : "Agenda"}
        </h2>
        <Button
          variant="ghost"
          disabled={!settings.data}
          onClick={() => {
            setError("")
            setEditing("new")
          }}
        >
          Tambah agenda
        </Button>
      </div>
      <div className="card">
        {bookName ? <p className="row-sub">Agenda dari buku {bookName}</p> : null}
        <div className="agenda-date-nav">
          <IconButton icon="chev_l" label="Hari sebelumnya" onClick={() => move(-1)} />
          <TextField
            label="Tanggal agenda"
            type="date"
            value={date}
            onChange={(e) => {
              if (e.target.value) setSelected(e.target.value)
            }}
          />
          <IconButton icon="chev_r" label="Hari berikutnya" onClick={() => move(1)} />
        </div>
        {date !== today ? (
          <Button variant="ghost" onClick={() => setSelected(null)}>
            Kembali ke hari ini
          </Button>
        ) : null}
        {q.isPending ? <Skeleton rows={2} /> : null}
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
        {q.data && !q.data.items.length ? (
          <p className="row-sub">Belum ada agenda pada tanggal ini. Tambahkan kegiatan atau pengingat keuangan.</p>
        ) : null}
        {q.data?.items.map((a) => (
          <article key={a.id} className={`agenda-item${a.completed ? " agenda-completed" : ""}`}>
            <button
              type="button"
              className="agenda-open"
              onClick={() => {
                setError("")
                setEditing(a)
              }}
            >
              <span className="row-sub">
                {a.time ?? "Sepanjang hari"} · {labels[a.kind]}
                {a.completed ? " · Selesai" : ""}
              </span>
              <span className="row-title">{a.title}</span>
              {a.note ? <span className="row-sub">{a.note}</span> : null}
            </button>
            <div className="agenda-actions">
              <Button variant="ghost" onClick={() => downloadAgenda(a)}>
                Tambahkan ke kalender
              </Button>
              <Button
                variant="ghost"
                loading={mutations.update.isPending}
                onClick={() =>
                  mutations.update.mutate({ id: a.id, input: { completed: !a.completed } }, { onError: fail })
                }
              >
                {a.completed ? "Buka lagi" : "Selesai"}
              </Button>
            </div>
          </article>
        ))}
      </div>
      <Sheet
        open={!!editing}
        title={editing === "new" ? "Tambah agenda" : "Ubah agenda"}
        onClose={() => setEditing(null)}
      >
        {editing && settings.data ? (
          <>
            <AgendaForm
              key={editing === "new" ? `new-${date}` : editing.id}
              agenda={editing === "new" ? undefined : editing}
              date={date}
              settings={settings.data}
              pending={mutations.create.isPending || mutations.update.isPending}
              error={error}
              onSave={save}
            />
            {editing !== "new" ? (
              <Button
                variant="ghost"
                full
                loading={mutations.remove.isPending}
                onClick={() =>
                  mutations.remove.mutate(editing.id, {
                    onSuccess: () => {
                      setEditing(null)
                      const id = editing.id
                      showSnackbar("Agenda dihapus", { undo: () => mutations.restore.mutate(id, { onError: fail }) })
                    },
                    onError: fail,
                  })
                }
              >
                Hapus agenda
              </Button>
            ) : null}
          </>
        ) : null}
      </Sheet>
    </section>
  )
}
