import type { AdvisorFilePreview } from "@vynance/shared"
import { Icon } from "@/components/Icon"
import { Sheet } from "@/components/Sheet"
import { ErrorState, Skeleton } from "@/components/States"
import { useAdvisorBlobUrl, useAdvisorFile } from "../hooks/useAdvisor"
import { PdfPreview } from "./PdfPreview"

type AttachmentPreviewProps = {
  bookId: string
  attachment: AdvisorFilePreview
  onClose: () => void
}
export function AttachmentPreview({ bookId, attachment, onClose }: AttachmentPreviewProps) {
  const file = useAdvisorFile(bookId, attachment.fileId),
    url = useAdvisorBlobUrl(file.data)
  const mime = attachment.mime ?? file.data?.type ?? ""
  return (
    <Sheet open title={attachment.name} onClose={onClose}>
      {attachment.fileId && file.isPending ? <Skeleton rows={4} /> : null}
      {file.isError ? <ErrorState message="Lampiran gagal dibuka." onRetry={() => void file.refetch()} /> : null}
      {url && mime.startsWith("image/") ? <img className="chat-image-preview" src={url} alt={attachment.name} /> : null}
      {file.data && mime === "application/pdf" ? <PdfPreview blob={file.data} /> : null}
      {url ? (
        <a className="btn btn-soft btn-full" href={url} download={attachment.name}>
          <Icon name="download" />
          Unduh berkas asli
        </a>
      ) : null}
      <details className="chat-extracted-preview" open={!mime.startsWith("image/") && mime !== "application/pdf"}>
        <summary>Teks hasil baca</summary>
        <pre>{attachment.text || "Belum ada teks yang terbaca."}</pre>
      </details>
      {!attachment.fileId ? (
        <p className="row-sub">
          Lampiran lama hanya menyimpan teks hasil baca. Unggah ulang untuk menyimpan berkas aslinya.
        </p>
      ) : null}
    </Sheet>
  )
}
