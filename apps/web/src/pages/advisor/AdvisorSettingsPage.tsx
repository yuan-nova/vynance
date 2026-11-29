/** biome-ignore-all lint/a11y/noNoninteractiveTabindex: Preview bergulir perlu fokus agar dapat digulir dengan keyboard. */
import { useNavigate } from "@tanstack/react-router"
import type { AdvisorSettings } from "@vynance/shared"
import { useRef, useState } from "react"
import Markdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { Button } from "@/components/Button"
import { ChipGroup } from "@/components/ChipGroup"
import { ErrorState, Skeleton } from "@/components/States"
import { TopBar } from "@/components/TopBar"
import { useAdvisorSettings, useImportAdvisorInstructions, useSaveAdvisorSettings } from "@/features/advisor"
import { useActiveBook } from "@/features/books"
import { usePrivacyMode } from "@/lib/hooks/usePrivacyMode"
import { showSnackbar } from "@/lib/snackbar"

export function AdvisorSettingsPage() {
  const navigate = useNavigate()
  const book = useActiveBook()
  const privacy = usePrivacyMode()
  return (
    <>
      <TopBar
        level={2}
        title="Pengaturan asisten"
        backLabel="Kembali ke Asisten Vynance"
        onBack={() => void navigate({ to: "/lainnya/asisten" })}
      />
      {privacy ? (
        <p className="body">Nonaktifkan mode privasi untuk melihat dan mengubah instruksi asisten.</p>
      ) : book ? (
        <AdvisorPreferences key={book.id} bookId={book.id} />
      ) : (
        <Skeleton rows={3} />
      )}
    </>
  )
}

function AdvisorPreferences({ bookId }: { bookId: string }) {
  const settings = useAdvisorSettings(bookId)
  const save = useSaveAdvisorSettings(bookId)
  const [draft, setDraft] = useState<AdvisorSettings | null>(null)
  const [mode, setMode] = useState<"edit" | "preview">("edit")
  const upload = useImportAdvisorInstructions()
  const fileInput = useRef<HTMLInputElement>(null)
  const busy = save.isPending || upload.isPending
  const value = draft ?? settings.data
  return (
    <section className="card advisor-preferences" aria-label="Preferensi asisten">
      {settings.isPending ? <Skeleton rows={2} /> : null}
      {settings.isError ? (
        <ErrorState message="Pengaturan gagal dimuat." onRetry={() => void settings.refetch()} />
      ) : null}
      {value ? (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            save.mutate(value, {
              onSuccess: () => {
                setDraft(null)
                showSnackbar("Pengaturan disimpan.")
              },
            })
          }}
        >
          <div className="advisor-instruction-toolbar">
            <ChipGroup
              label="Instruksi tambahan"
              options={[
                { value: "edit", label: "Edit" },
                { value: "preview", label: "Preview" },
              ]}
              value={mode}
              onChange={setMode}
            />
            <Button
              variant="soft"
              loading={upload.isPending}
              disabled={busy}
              onClick={() => fileInput.current?.click()}
            >
              Impor TXT / MD
            </Button>
            <input
              ref={fileInput}
              type="file"
              className="sr-only"
              accept=".txt,.md,text/plain,text/markdown"
              disabled={busy}
              aria-label="Impor berkas instruksi TXT atau MD"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ""
                if (!file) return
                upload.mutate(file, {
                  onSuccess: (instructions) => {
                    setDraft((previous) => ({ ...(previous ?? value), instructions }))
                    setMode("preview")
                    showSnackbar("Berkas diimpor. Periksa isinya, lalu simpan pengaturan.")
                  },
                })
              }}
            />
          </div>
          {mode === "edit" ? (
            <textarea
              className="field-input advisor-instruction-editor"
              aria-label="Instruksi tambahan"
              aria-describedby="advisor-instruction-hint"
              maxLength={4000}
              value={value.instructions}
              disabled={busy}
              placeholder="Misalnya: hitung anggaran dari penghasilan bersih dan utamakan pelunasan utang berbunga tertinggi."
              onChange={(event) => setDraft({ ...value, instructions: event.target.value })}
            />
          ) : (
            <section
              className="field-input advisor-instruction-preview chat-markdown"
              aria-label="Preview instruksi tambahan"
              tabIndex={0}
            >
              {value.instructions.trim() ? (
                <Markdown
                  skipHtml
                  remarkPlugins={[remarkGfm]}
                  components={{
                    img: () => null,
                    a: ({ children, href }) => (
                      <a href={href} target="_blank" rel="noopener noreferrer">
                        {children}
                      </a>
                    ),
                  }}
                >
                  {value.instructions}
                </Markdown>
              ) : (
                <p className="row-sub">Belum ada instruksi. Tulis di mode Edit atau impor berkas TXT/MD.</p>
              )}
            </section>
          )}
          <p id="advisor-instruction-hint" className="row-sub">
            {value.instructions.length.toLocaleString("id-ID")} / 4.000 karakter. Impor berkas mengganti isi instruksi.
            Perubahan disimpan setelah kamu menekan Simpan pengaturan.
          </p>
          {upload.isError ? (
            <p className="field-error" role="alert">
              {upload.error.message}
            </p>
          ) : null}
          <p className="row-sub">
            Atur cara analisis, asumsi, dan preferensi perhitungan. Asisten tetap membahas aplikasi dan keuangan serta
            mengikuti izin aksesmu.
          </p>
          <label className="field">
            <span className="field-label">Eksekusi semua aksi asisten</span>
            <select
              className="field-input"
              value={value.executionMode}
              disabled={busy}
              onChange={(event) =>
                setDraft({ ...value, executionMode: event.target.value === "direct" ? "direct" : "confirm" })
              }
            >
              <option value="confirm">Konfirmasi dahulu</option>
              <option value="direct">Langsung jalankan</option>
            </select>
          </label>
          <p className="row-sub">
            {value.executionMode === "direct"
              ? "Permintaan perubahan yang jelas dan lengkap langsung dijalankan, termasuk penghapusan yang kamu minta. Jika ada rincian wajib yang belum jelas, asisten akan bertanya. Gambar tanpa perintah hanya diringkas."
              : "Semua perubahan data menunggu tombol konfirmasi."}{" "}
            Pengaturan ini berlaku di semua bukumu.
          </p>
          {save.isError ? (
            <p className="field-error" role="alert">
              {save.error.message}
            </p>
          ) : null}
          <Button type="submit" variant="primary" full loading={save.isPending} disabled={!draft || busy}>
            Simpan pengaturan
          </Button>
        </form>
      ) : null}
    </section>
  )
}
