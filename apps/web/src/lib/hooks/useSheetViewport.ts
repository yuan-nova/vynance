import { type RefObject, useEffect } from "react"

/**
 * iOS Safari: saat keyboard muncul, layout viewport tetap setinggi layar dan halaman di belakang
 * ikut digeser, jadi sheet `position: fixed` "naik" lalu memantul balik waktu digulir. Sheet dipasang
 * ke visualViewport (tinggi + offset) dan body dikunci, sehingga yang bergulir hanya isi sheet.
 */
export function useSheetViewport(ref: RefObject<HTMLElement | null>, open: boolean): void {
  // sinkron: gaya body dan ukuran visualViewport
  useEffect(() => {
    if (!open) return
    const root = ref.current
    const body = document.body
    const scrollY = window.scrollY
    const prev = { position: body.style.position, top: body.style.top, width: body.style.width }
    body.style.position = "fixed"
    body.style.top = `-${scrollY}px`
    body.style.width = "100%"

    const vv = window.visualViewport
    const sync = (): void => {
      if (!root || !vv) return
      root.style.setProperty("--vv-top", `${vv.offsetTop}px`)
      root.style.setProperty("--vv-h", `${vv.height}px`)
    }
    sync()
    vv?.addEventListener("resize", sync)
    vv?.addEventListener("scroll", sync)
    return () => {
      vv?.removeEventListener("resize", sync)
      vv?.removeEventListener("scroll", sync)
      body.style.position = prev.position
      body.style.top = prev.top
      body.style.width = prev.width
      window.scrollTo(0, scrollY)
    }
  }, [open, ref])
}
