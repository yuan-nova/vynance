import { Link, useNavigate } from "@tanstack/react-router"
import {
  type AdvisorAction,
  type AdvisorAttachment,
  type AdvisorFilePreview,
  dateOnlySchema,
  formatMoney,
  formatMonth,
  monthOf,
} from "@vynance/shared"
import { useRef, useState } from "react"
import Markdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { Button, IconButton } from "@/components/Button"
import { Icon } from "@/components/Icon"
import { Sheet } from "@/components/Sheet"
import { ErrorState, Skeleton } from "@/components/States"
import { TopBar } from "@/components/TopBar"
import {
  AttachmentPreview,
  advisorFileUrl,
  useAdvisorChat,
  useAdvisorConsent,
  useAdvisorDecision,
  useAdvisorHistory,
  useAdvisorScroll,
  useClearAdvisorHistory,
  useReadAdvisorFile,
  useSaveConsent,
} from "@/features/advisor"
import { useActiveBook } from "@/features/books"
import { usePrivacyMode } from "@/lib/hooks/usePrivacyMode"
import { showSnackbar } from "@/lib/snackbar"

const SUGGESTIONS = [
  { icon: "list", title: "Catat transaksi", text: "Bantu saya mencatat pengeluaran hari ini." },
  {
    icon: "pie",
    title: "Atur anggaran",
    text: "Bantu saya menyusun anggaran bulan depan berdasarkan penghasilan saya.",
  },
  { icon: "trend", title: "Tinjau keuangan", text: "Apa yang paling perlu saya perbaiki dari keuangan bulan ini?" },
] as const
const LABELS: Record<string, string> = {
  amount: "Nominal",
  txDate: "Tanggal",
  walletId: "Rekening",
  toWalletId: "Rekening tujuan",
  categoryId: "Kategori",
  assetId: "Aset",
  note: "Catatan",
  type: "Jenis",
  id: "Data yang diubah",
  input: "Perubahan",
  month: "Bulan",
  version: "Versi anggaran",
  spendingCap: "Batas pengeluaran",
  defaultWalletId: "Rekening utama",
  method: "Metode",
  incomes: "Penghasilan khusus",
  allocations: "Alokasi",
  kind: "Jenis",
  mode: "Cara alokasi",
  percentBp: "Persentase (basis poin)",
  investmentTypeId: "Jenis investasi",
  sourceType: "Sumber",
  sourceId: "Rencana",
  period: "Periode",
  name: "Nama",
  targetAmount: "Target",
  initialAmount: "Saldo awal",
  targetDate: "Tanggal target",
  contributedOn: "Tanggal setoran",
  monthlyAmount: "Nominal bulanan",
  recurring: "Rutin",
  active: "Aktif",
  archived: "Diarsipkan",
  gross: "Gaji kotor",
  deductions: "Potongan",
  net: "Gaji bersih",
  haulStart: "Awal haul",
  icon: "Ikon",
  color: "Warna",
  budgetGroup: "Kelompok anggaran",
  cycle: "Siklus",
  billingDay: "Tanggal tagihan",
  billingMonth: "Bulan tagihan",
  currency: "Mata uang",
  price: "Harga",
  startDate: "Mulai",
  currentValue: "Nilai sekarang",
  costBasis: "Modal",
  units: "Unit",
  returnBp: "Imbal hasil (basis poin)",
  carriedOver: "Sisa bawaan",
}
const VALUES: Record<string, string> = {
  income: "Penerimaan",
  expense: "Pengeluaran",
  transfer: "Transfer",
  // biome-ignore lint/style/useNamingConvention: shared transaction enum
  asset_buy: "Beli aset",
  // biome-ignore lint/style/useNamingConvention: shared transaction enum
  asset_sell: "Jual aset",
  subscription: "Langganan",
  monthly: "Bulanan",
  yearly: "Tahunan",
  custom: "Khusus",
  amount: "Nominal",
  percent: "Persentase",
  investment: "Investasi",
  cash: "Tunai",
  bank: "Bank",
  credit: "Kartu kredit",
  active: "Aktif",
  passive: "Pasif",
}
function DetailValue({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <>Tanpa isian</>
  if (typeof value === "boolean") return <>{value ? "Ya" : "Tidak"}</>
  if (Array.isArray(value))
    return (
      <div className="chat-detail-array">
        {value.length
          ? value.map((v, i) => (
              <div key={String(i)}>
                <DetailValue value={v} />
              </div>
            ))
          : "Tidak ada"}
      </div>
    )
  if (typeof value === "object")
    return (
      <dl className="chat-details">
        {Object.entries(value).map(([k, v]) => (
          <div key={k}>
            <dt>{LABELS[k] ?? k}</dt>
            <dd>
              <DetailValue
                value={
                  typeof v === "string" &&
                  [
                    "amount",
                    "spendingCap",
                    "monthlyAmount",
                    "targetAmount",
                    "initialAmount",
                    "gross",
                    "deductions",
                    "net",
                    "currentValue",
                    "costBasis",
                    "carriedOver",
                  ].includes(k) &&
                  /^\d+$/.test(v)
                    ? formatMoney(BigInt(v))
                    : v
                }
              />
            </dd>
          </div>
        ))}
      </dl>
    )
  return <>{VALUES[String(value)] ?? String(value)}</>
}
function ActionCard({
  action,
  busy,
  onDecide,
}: {
  action: AdvisorAction
  busy: boolean
  onDecide: (id: string, decision: "confirm" | "cancel") => void
}) {
  const date = dateOnlySchema.safeParse(action.details.txDate)
  const transactionMonth = date.success ? date.data.slice(0, 7) : null
  const isTransaction = [
    "transactions.create",
    "transactions.update",
    "transactions.restore",
    "planned.realize",
    "zakat.pay",
  ].includes(action.name)
  const note = typeof action.details.note === "string" ? action.details.note.slice(0, 100) : undefined
  return (
    <section className="chat-action" aria-label={action.title}>
      <div className="chat-action-heading">
        <Icon name={action.status === "done" ? "check" : "edit"} />
        <h3>{action.title}</h3>
      </div>
      <DetailValue value={action.details} />
      {isTransaction && transactionMonth && transactionMonth !== monthOf(new Date()) ? (
        <p className="row-sub">
          Transaksi ini masuk ke daftar bulan <strong>{formatMonth(transactionMonth)}</strong> sesuai tanggal yang
          dipilih.
        </p>
      ) : null}
      {action.error ? (
        <p className="field-error" role="alert">
          {action.error}
        </p>
      ) : null}
      {action.status === "pending" ? (
        <>
          <p className="row-sub">Periksa rincian ini. Data berubah setelah kamu mengonfirmasi.</p>
          <div className="chat-action-buttons">
            <Button loading={busy} onClick={() => onDecide(action.id, "confirm")}>
              Konfirmasi
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => onDecide(action.id, "cancel")}>
              Batalkan
            </Button>
          </div>
        </>
      ) : (
        <p className="chat-action-state">
          {action.status === "done"
            ? "Berhasil disimpan"
            : action.status === "cancelled"
              ? "Dibatalkan"
              : action.status === "running"
                ? "Sedang diproses. Periksa data sebelum mengulangi."
                : "Belum berhasil. Periksa data sebelum mengulangi."}
        </p>
      )}
      {action.status === "done" && isTransaction && transactionMonth ? (
        <Link
          className="link-row"
          to="/transaksi"
          search={{ bulan: transactionMonth, jenis: "semua", mode: "riwayat", cari: note }}
        >
          Lihat di Transaksi · {formatMonth(transactionMonth)}
        </Link>
      ) : null}
    </section>
  )
}
export function AdvisorPage() {
  const book = useActiveBook()
  return (
    <AdvisorChat key={book?.id ?? ""} bookId={book?.id ?? ""} bookName={`${book?.name ?? ""} · ${book?.code ?? ""}`} />
  )
}
function AdvisorChat({ bookId, bookName }: { bookId: string; bookName: string }) {
  const privacy = usePrivacyMode()
  const navigate = useNavigate(),
    consent = useAdvisorConsent(bookId),
    save = useSaveConsent(bookId)
  const agreed = Boolean(consent.data?.consentedAt),
    history = useAdvisorHistory(bookId, agreed),
    chat = useAdvisorChat(bookId),
    decision = useAdvisorDecision(bookId),
    clear = useClearAdvisorHistory(bookId),
    read = useReadAdvisorFile(bookId)
  const [draft, setDraft] = useState(""),
    [attaching, setAttaching] = useState(false),
    [attachments, setAttachments] = useState<AdvisorAttachment[]>([]),
    [preview, setPreview] = useState<AdvisorFilePreview | null>(null),
    [clearOpen, setClearOpen] = useState(false)
  const end = useRef<HTMLDivElement>(null),
    input = useRef<HTMLTextAreaElement>(null),
    attachingRef = useRef(false)
  const turns = history.data ?? [],
    busy = chat.isPending || decision.isPending || attaching || read.isPending || clear.isPending
  useAdvisorScroll(end, history.isSuccess ? turns.length : -1)
  const report = (e: unknown) =>
    showSnackbar(e instanceof Error ? e.message : "Terjadi kesalahan. Coba lagi.", { tone: "error" })
  const send = (question: string) => {
    const q =
      question.trim() ||
      (attachments.length
        ? "Tampilkan ringkasan lampiran ini dan tawarkan pencatatan atau analisis. Jangan mengubah data dulu."
        : "")
    if (!q || busy) return
    chat.mutate(
      { question: q, attachments },
      {
        onSuccess: () => {
          setDraft("")
          setAttachments([])
        },
        onError: report,
      },
    )
  }
  const attach = async (files: File[]) => {
    if (!files.length || attachingRef.current || busy) return
    if (files.length + attachments.length > 5) {
      report(new Error("Maksimal 5 lampiran per pesan."))
      return
    }
    const loaded: AdvisorAttachment[] = []
    attachingRef.current = true
    setAttaching(true)
    for (const file of files)
      try {
        loaded.push(await read.mutateAsync({ file }))
      } catch (e) {
        report(e)
      }
    setAttachments((previous) => [...previous, ...loaded])
    attachingRef.current = false
    setAttaching(false)
  }
  return (
    <>
      <TopBar
        level={2}
        title="Asisten Vynance"
        backLabel="Kembali ke Lainnya"
        onBack={() => void navigate({ to: "/lainnya" })}
        action={
          <>
            <IconButton
              icon="sliders"
              label="Pengaturan asisten"
              disabled={busy}
              onClick={() => void navigate({ to: "/lainnya/asisten/pengaturan" })}
            />
            {agreed ? (
              <IconButton
                tone="danger"
                icon="trash"
                label="Hapus riwayat percakapan"
                disabled={busy || !turns.length}
                onClick={() => setClearOpen(true)}
              />
            ) : null}
          </>
        }
      />
      <p className="row-sub advisor-sub">{bookName} · Riwayat pribadi, tersimpan di akunmu</p>
      {consent.isPending ? <Skeleton rows={2} /> : null}
      {consent.isError ? <ErrorState message="Asisten gagal dimuat." onRetry={() => void consent.refetch()} /> : null}
      {consent.data && !agreed ? (
        <section className="card advisor-consent">
          <Icon name="spark" size={28} />
          <h2 className="h2">Bantu kelola keuangan lewat percakapan</h2>
          <p className="body">
            Tanya kondisi keuangan, analisis dokumen, atau siapkan pencatatan. Kamu bisa memilih konfirmasi dahulu atau
            langsung menjalankan permintaan yang lengkap.
          </p>
          <p className="body">
            Untuk menjawab, data buku aktif, percakapan sebelumnya, dan teks lampiran dikirim ke OpenRouter serta
            penyedia model. Gambar dibaca dengan AI dan juga dikirim ke penyedia model. Hindari dokumen berisi kata
            sandi atau data yang tidak perlu.
          </p>
          <p className="row-sub">
            Percakapan dan berkas lampiran disimpan di akunmu. Kamu bisa menghapus riwayat dan mencabut izin kapan saja.
          </p>
          <Button full loading={save.isPending} onClick={() => save.mutate(true, { onError: report })}>
            Setuju dan mulai
          </Button>
        </section>
      ) : null}
      {agreed && privacy ? (
        <p className="body">
          Mode privasi aktif. Nonaktifkan mode privasi untuk melihat percakapan dan mencatat lewat chat.
        </p>
      ) : null}
      {agreed && !privacy ? (
        <div className="chat-workspace">
          <div className="chat-thread">
            {history.isPending ? <Skeleton rows={4} /> : null}
            {history.isError ? (
              <ErrorState message="Riwayat gagal dimuat." onRetry={() => void history.refetch()} />
            ) : null}
            {history.isSuccess && !turns.length ? (
              <section className="chat-welcome">
                <span className="tile tile-pri">
                  <Icon name="spark" size={24} />
                </span>
                <h2>Apa yang ingin kamu bereskan?</h2>
                <p>Catat uang masuk dan keluar, susun anggaran, atau pahami dokumen keuanganmu.</p>
                <div className="chat-suggestions">
                  {SUGGESTIONS.map((s) => (
                    <button
                      type="button"
                      key={s.title}
                      disabled={busy}
                      onClick={() => {
                        setDraft(s.text)
                        input.current?.focus()
                      }}
                    >
                      <Icon name={s.icon} />
                      <span>{s.title}</span>
                      <Icon name="chev_r" size={16} />
                    </button>
                  ))}
                </div>
              </section>
            ) : null}
            <ol className="plain-list advisor-chat" aria-label="Percakapan">
              {turns.map((t) => (
                <li key={t.id} className="advisor-turn">
                  <div className="chat-user">
                    <p className="advisor-q">{t.question}</p>
                    {t.files.length ? (
                      <ul className="chat-saved-files">
                        {t.files.map((file) => (
                          <li key={file.fileId ?? file.name}>
                            <button
                              type="button"
                              className="chat-file-card"
                              onClick={() => setPreview({ ...file, mime: file.mime ?? null, size: file.size ?? null })}
                            >
                              {file.fileId && file.mime?.startsWith("image/") ? (
                                <img src={advisorFileUrl(bookId, file.fileId)} alt="" loading="lazy" />
                              ) : (
                                <Icon name="doc" size={24} />
                              )}
                              <span>
                                <strong>{file.name}</strong>
                                <small>
                                  Tekan untuk preview
                                  {file.size ? ` · ${Math.ceil(file.size / 1024)} KB` : " · Teks hasil baca"}
                                </small>
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : t.attachments.length ? (
                      <ul className="chat-file-names">
                        {t.attachments.map((name) => (
                          <li key={name}>{name}</li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                  <div className="chat-assistant">
                    <div className="chat-speaker">
                      <Icon name="spark" size={16} />
                      <span>Vynance</span>
                    </div>
                    <div className="chat-markdown">
                      <Markdown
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
                        {t.answer}
                      </Markdown>
                    </div>
                    {t.actions.map((action) => (
                      <ActionCard
                        key={action.id}
                        action={action}
                        busy={busy}
                        onDecide={(id, d) => decision.mutate({ id, decision: d }, { onError: report })}
                      />
                    ))}
                  </div>
                </li>
              ))}
            </ol>
            {chat.isPending ? (
              <div className="chat-pending" role="status">
                <p className="advisor-q">{chat.variables.question}</p>
                <p>
                  <span className="spinner" /> Menyiapkan jawaban dan memeriksa data…
                </p>
              </div>
            ) : null}
            {chat.isError ? (
              <p className="field-error" role="alert">
                Pesan belum selesai. Riwayat dan isianmu tetap tersedia. Coba kirim lagi.
              </p>
            ) : null}
            <div className="chat-footer">
              <p className="row-sub">Periksa angka dan rincian sebelum mengonfirmasi. AI bisa keliru.</p>
              <button
                type="button"
                className="link-row"
                disabled={busy}
                onClick={() => save.mutate(false, { onError: report })}
              >
                Cabut izin AI
              </button>
            </div>
            <div ref={end} />
          </div>
          <form
            className="chat-composer"
            onSubmit={(e) => {
              e.preventDefault()
              send(draft)
            }}
          >
            {attachments.length ? (
              <ul className="chat-attachments">
                {attachments.map((file, i) => (
                  <li key={file.fileId ?? file.name}>
                    <button
                      type="button"
                      className="chat-draft-file"
                      onClick={() => setPreview({ ...file, mime: file.mime ?? null, size: file.size ?? null })}
                    >
                      <Icon name="doc" size={16} />
                      <span>{file.name}</span>
                      <small>Preview</small>
                    </button>
                    <IconButton
                      tone="danger"
                      icon="close"
                      label={`Hapus lampiran ${file.name}`}
                      disabled={busy}
                      onClick={() => setAttachments((files) => files.filter((_, index) => i !== index))}
                    />
                  </li>
                ))}
              </ul>
            ) : null}
            <label className="sr-only" htmlFor="chat-message">
              Pesan untuk asisten
            </label>
            <textarea
              ref={input}
              id="chat-message"
              rows={2}
              maxLength={4000}
              placeholder="Tulis pesan, misalnya: catat makan siang 35 ribu dari tunai…"
              value={draft}
              disabled={chat.isPending}
              onChange={(e) => setDraft(e.target.value)}
              onPaste={(e) => {
                const files = Array.from(e.clipboardData.files)
                if (!files.length) return
                e.preventDefault()
                void attach(files)
              }}
            />
            <div className="chat-composer-actions">
              <label className="chat-attach">
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  aria-label="Lampirkan foto"
                  disabled={busy || attachments.length >= 5}
                  onChange={(e) => {
                    const files = Array.from(e.target.files ?? [])
                    e.target.value = ""
                    void attach(files)
                  }}
                />
                <Icon name="camera" />
                <span>Foto</span>
              </label>
              <label className="chat-attach">
                <input
                  type="file"
                  multiple
                  aria-label="Lampirkan berkas"
                  accept=".png,.jpg,.jpeg,.webp,.bmp,.pdf,.docx,.xlsx,.csv,.tsv,.txt,.md,.json,.xml,.log,.yaml,.yml"
                  disabled={busy || attachments.length >= 5}
                  onChange={(e) => {
                    const files = Array.from(e.target.files ?? [])
                    e.target.value = ""
                    void attach(files)
                  }}
                />
                <Icon name="plus" />
                <span>{attaching ? "Membaca…" : "Berkas"}</span>
              </label>
              <Button
                icon="send"
                type="submit"
                loading={chat.isPending}
                disabled={busy || (!draft.trim() && !attachments.length) || history.isError}
              >
                Kirim
              </Button>
            </div>
            <details className="chat-upload-options">
              <summary>Opsi dan format lampiran</summary>

              <p className="chat-file-hint">
                Gambar, PDF, DOCX, XLSX, CSV, TXT · Maks. 5 berkas, 10 MB/berkas, PDF 20 halaman.
              </p>
              <p className="chat-file-hint">
                Untuk screenshot, pilih Foto. Jika pemilih file menutup browser, salin gambar lalu tempel di kolom
                pesan. Jika gambar tidak bisa ditempel, buka Vynance di browser lain dan coba lagi.
              </p>
            </details>
          </form>
        </div>
      ) : null}
      {preview ? (
        <AttachmentPreview
          key={preview.fileId ?? preview.name}
          bookId={bookId}
          attachment={preview}
          onClose={() => setPreview(null)}
        />
      ) : null}
      <Sheet open={clearOpen} title="Hapus riwayat percakapan?" onClose={() => setClearOpen(false)}>
        <p className="body">
          Percakapan, berkas lampiran, dan usulan aksi akan dihapus dari buku ini untuk akunmu. Transaksi yang sudah
          disimpan tetap ada.
        </p>
        <Button
          full
          variant="destructive"
          loading={clear.isPending}
          onClick={() => clear.mutate(undefined, { onSuccess: () => setClearOpen(false), onError: report })}
        >
          Hapus riwayat
        </Button>
      </Sheet>
    </>
  )
}
