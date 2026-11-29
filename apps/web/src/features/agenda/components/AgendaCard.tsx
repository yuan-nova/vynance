import { Link } from "@tanstack/react-router"
import { type Agenda, agendaLocalDate, agendaStatus, DEFAULT_AGENDA_SETTINGS, formatDate } from "@vynance/shared"
import { useRef, useState } from "react"
import { IconButton } from "@/components/Button"
import { Icon } from "@/components/Icon"
import { ErrorState, Skeleton } from "@/components/States"
import { useAgenda, useAgendaSettings } from "../hooks/useAgenda"
import { AgendaDateStrip } from "./AgendaDateStrip"
import { AgendaDetailsSheet } from "./AgendaDetailsSheet"
import "./agenda.css"

const kindIcons = { activity: "cal", bill: "doc", debt: "out", receivable: "in" } as const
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
  const today = agendaLocalDate(new Date(), settings.data?.timezone ?? DEFAULT_AGENDA_SETTINGS.timezone)
  const [selected, setSelected] = useState<string | null>(initialDate ?? null)
  const date = selected ?? today
  const q = useAgenda(bookId, date)
  const items = q.data?.items.filter((a) => agendaStatus(a) === "active") ?? []
  const [opened, setOpened] = useState<Agenda | null>(null)
  const rail = useRef<HTMLDivElement>(null)
  return (
    <section className="agenda-overview section" aria-labelledby="home-agenda">
      <div className="agenda-overview-head">
        <h2 id="home-agenda" className="h2">
          {date === today ? "Agenda hari ini" : formatDate(date)}
        </h2>
        <Link to="/agenda" search={{ tanggal: date, buku: bookId }} className="text-link">
          Lihat semua
        </Link>
      </div>
      {bookName ? <p className="row-sub">Buku {bookName}</p> : null}
      <AgendaDateStrip value={date} today={today} onChange={setSelected} />
      {q.isPending ? <Skeleton rows={1} height={104} /> : null}
      {q.isError ? (
        <ErrorState message="Agenda gagal dimuat." onRetry={() => void q.refetch()} retrying={q.isFetching} />
      ) : null}
      {q.data && !items.length ? (
        <p className="agenda-overview-empty">Tidak ada agenda terjadwal pada tanggal ini.</p>
      ) : null}
      {items.length ? (
        <>
          <section
            className="agenda-card-rail"
            ref={rail}
            data-horizontal-scroll
            aria-label="Agenda pada tanggal yang dipilih"
          >
            {items.map((a) => (
              <button
                key={a.id}
                type="button"
                className={`agenda-mini agenda-kind-${a.kind}`}
                onClick={() => setOpened(a)}
                aria-label={`Lihat agenda ${a.title}`}
              >
                <span className="agenda-mini-top">
                  <span className="agenda-mini-icon">
                    <Icon name={kindIcons[a.kind]} size={18} />
                  </span>
                  <Icon name="more" size={17} />
                </span>
                <span className="agenda-mini-time">{a.time ?? "Sepanjang hari"}</span>
                <span className="agenda-mini-title">{a.title}</span>
              </button>
            ))}
          </section>
          {items.length > 1 ? (
            <div className="agenda-rail-foot">
              <span className="row-sub">{items.length} agenda</span>
              <span className="agenda-rail-controls">
                <IconButton
                  icon="chev_l"
                  label="Geser agenda ke kiri"
                  onClick={() => rail.current?.scrollBy({ left: -220, behavior: "smooth" })}
                />
                <IconButton
                  icon="chev_r"
                  label="Geser agenda ke kanan"
                  onClick={() => rail.current?.scrollBy({ left: 220, behavior: "smooth" })}
                />
              </span>
            </div>
          ) : null}
        </>
      ) : null}
      <AgendaDetailsSheet bookId={bookId} agenda={opened} onClose={() => setOpened(null)} />
    </section>
  )
}
