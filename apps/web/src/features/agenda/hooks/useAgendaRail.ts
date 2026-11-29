import { useLayoutEffect, useRef } from "react"
export function useAgendaRail(value: string) {
  const rail = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const el = rail.current,
      selected = el?.querySelector<HTMLElement>(`[data-date="${value}"]`)
    if (el && selected) {
      if (el.contains(document.activeElement)) selected.focus({ preventScroll: true })
      el.scrollLeft = selected.offsetLeft - el.offsetLeft - el.clientWidth / 2 + selected.clientWidth / 2
    }
  }, [value])
  return rail
}
