import { useRef, useState } from "react"
import { IconButton } from "@/components/Button"
import { useAdvisorPdf } from "../hooks/useAdvisor"

type PdfPreviewProps = { blob: Blob }
export function PdfPreview({ blob }: PdfPreviewProps) {
  const canvas = useRef<HTMLCanvasElement>(null),
    [page, setPage] = useState(1),
    state = useAdvisorPdf(blob, canvas, page)
  return (
    <div className="chat-pdf-preview">
      <div className="chat-pdf-controls">
        <IconButton
          icon="chev_l"
          label="Halaman PDF sebelumnya"
          disabled={page <= 1 || state.loading}
          onClick={() => setPage((v) => v - 1)}
        />
        <span aria-live="polite">
          Halaman {page}
          {state.pages ? ` dari ${state.pages}` : ""}
        </span>
        <IconButton
          icon="chev_r"
          label="Halaman PDF berikutnya"
          disabled={page >= state.pages || state.loading}
          onClick={() => setPage((v) => v + 1)}
        />
      </div>
      {state.loading ? (
        <p className="row-sub" role="status">
          Membuka PDF…
        </p>
      ) : null}
      {state.error ? (
        <p className="field-error" role="alert">
          Preview PDF tidak tersedia. Unduh berkas asli untuk membukanya.
        </p>
      ) : null}
      <canvas
        ref={canvas}
        role="img"
        aria-label={`Preview halaman ${page} PDF`}
        hidden={state.loading || state.error}
      />
    </div>
  )
}
