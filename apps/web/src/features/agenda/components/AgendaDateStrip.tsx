import { shiftAgendaDate } from "@vynance/shared"
import { useState } from "react"
import { useAgendaRail } from "../hooks/useAgendaRail"
export function AgendaDateStrip({
  value,
  today,
  onChange,
}: {
  value: string
  today: string
  onChange: (date: string) => void
}) {
  const [anchor, setAnchor] = useState(value)
  const rail = useAgendaRail(value)
  const choose = (date: string) => {
    if (Math.abs(Date.parse(date) - Date.parse(anchor)) > 45 * 86400000) setAnchor(date)
    onChange(date)
  }
  return (
    <nav
      className="agenda-date-strip"
      ref={rail}
      aria-label="Pilih tanggal agenda"
      data-horizontal-scroll
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault()
          choose(shiftAgendaDate(value, e.key === "ArrowLeft" ? -1 : 1))
        }
      }}
    >
      {Array.from({ length: 121 }, (_, i) => shiftAgendaDate(anchor, i - 60)).map((date) => {
        const at = new Date(`${date}T12:00:00Z`)
        return (
          <button
            key={date}
            type="button"
            data-date={date}
            tabIndex={date === value ? 0 : -1}
            className={`agenda-day${date === today ? " agenda-day-today" : ""}`}
            aria-pressed={date === value}
            aria-label={new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeZone: "UTC" }).format(at)}
            onClick={() => choose(date)}
          >
            <span>{new Intl.DateTimeFormat("id-ID", { weekday: "short", timeZone: "UTC" }).format(at)}</span>
            <strong>{at.getUTCDate()}</strong>
          </button>
        )
      })}
    </nav>
  )
}
