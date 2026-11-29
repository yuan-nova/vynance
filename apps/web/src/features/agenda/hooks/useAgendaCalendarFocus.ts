import { shiftAgendaDate } from "@vynance/shared"
import { useLayoutEffect, useRef } from "react"
export function useAgendaCalendarFocus(date: string, onChange: (date: string) => void) {
  const ref = useRef<HTMLFieldSetElement>(null)
  const focusPending = useRef(false)
  useLayoutEffect(() => {
    if (focusPending.current) {
      ref.current?.querySelector<HTMLButtonElement>(`[data-date="${date}"]`)?.focus()
      focusPending.current = false
    }
  }, [date])
  const move = (key: string) => {
    const delta = new Map([
      ["ArrowLeft", -1],
      ["ArrowRight", 1],
      ["ArrowUp", -7],
      ["ArrowDown", 7],
    ]).get(key)
    if (delta === undefined) return false
    focusPending.current = true
    onChange(shiftAgendaDate(date, delta))
    return true
  }
  return { ref, move }
}
