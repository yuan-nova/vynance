import { type Agenda, formatMonth, shiftAgendaDate, shiftAgendaMonth } from "@vynance/shared"
import { IconButton } from "@/components/Button"
import { useAgendaCalendarFocus } from "../hooks/useAgendaCalendarFocus"
export function AgendaCalendar({
  date,
  today,
  items,
  onChange,
}: {
  date: string
  today: string
  items: Agenda[]
  onChange: (date: string) => void
}) {
  const month = date.slice(0, 7),
    first = `${month}-01`
  const keyboard = useAgendaCalendarFocus(date, onChange)
  const weekday = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()
  const count = Math.ceil((days + weekday) / 7) * 7
  const dates = new Set(items.filter((a) => !a.completed && !a.cancelled).map((a) => a.date))
  return (
    <section className="agenda-calendar" aria-label="Kalender agenda">
      <div className="agenda-month-head">
        <IconButton icon="chev_l" label="Bulan sebelumnya" onClick={() => onChange(shiftAgendaMonth(date, -1))} />
        <h2 className="h2" aria-live="polite">
          {formatMonth(month)}
        </h2>
        <IconButton icon="chev_r" label="Bulan berikutnya" onClick={() => onChange(shiftAgendaMonth(date, 1))} />
      </div>
      <div className="agenda-weekdays" aria-hidden="true">
        {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <fieldset
        className="agenda-calendar-grid"
        ref={keyboard.ref}
        aria-label={formatMonth(month)}
        onKeyDown={(e) => {
          if (keyboard.move(e.key)) e.preventDefault()
        }}
      >
        {Array.from({ length: count }, (_, i) => shiftAgendaDate(first, i - weekday)).map((value) => (
          <button
            type="button"
            key={value}
            data-date={value}
            className={`agenda-calendar-day${value.slice(0, 7) !== month ? " agenda-day-outside" : ""}`}
            aria-pressed={value === date}
            aria-current={value === today ? "date" : undefined}
            tabIndex={value === date ? 0 : -1}
            aria-label={new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeZone: "UTC" }).format(
              new Date(`${value}T12:00:00Z`),
            )}
            onClick={() => onChange(value)}
          >
            <span>{Number(value.slice(8))}</span>
            {dates.has(value) ? <span className="agenda-date-dot" aria-hidden="true" /> : null}
          </button>
        ))}
      </fieldset>
    </section>
  )
}
