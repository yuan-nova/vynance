import { type AgendaSettings, agendaSettingsSchema } from "@vynance/shared"
import { type FormEvent, useState } from "react"
import { Button } from "@/components/Button"
import { ErrorState, Skeleton } from "@/components/States"
import { Switch } from "@/components/Switch"
import { TextField } from "@/components/TextField"
import { showSnackbar } from "@/lib/snackbar"
import { useAgendaMutations, useAgendaPush, useAgendaSettings } from "../hooks/useAgenda"
import { ReminderOffsets } from "./ReminderOffsets"
import "./agenda.css"

function SettingsForm({
  initial,
  pending,
  onSave,
}: {
  initial: AgendaSettings
  pending: boolean
  onSave: (v: AgendaSettings) => void
}) {
  const [value, setValue] = useState(initial)
  const [error, setError] = useState("")
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const parsed = agendaSettingsSchema.safeParse(value)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Periksa pengaturan.")
      return
    }
    setError("")
    onSave(parsed.data)
  }
  return (
    <form className="agenda-form" onSubmit={submit}>
      <Switch
        label="Ringkasan agenda harian"
        hint="Satu notifikasi berisi agenda hari ini. Tidak dikirim jika tidak ada agenda."
        checked={value.dailyEnabled}
        onChange={(dailyEnabled) => setValue({ ...value, dailyEnabled })}
      />
      {value.dailyEnabled ? (
        <TextField
          label="Jam pengingat harian"
          type="time"
          required
          value={value.dailyTime}
          onChange={(e) => setValue({ ...value, dailyTime: e.target.value })}
        />
      ) : null}
      <TextField
        label="Zona waktu"
        value={value.timezone}
        onChange={(e) => setValue({ ...value, timezone: e.target.value })}
        hint="Contoh: Asia/Jakarta, Asia/Makassar, atau Asia/Jayapura."
      />
      <ReminderOffsets value={value.offsets} onChange={(offsets) => setValue({ ...value, offsets })} />
      <p className="field-hint">
        Pengingat sebelum agenda menjadi default catatan baru. Agenda lama tetap memakai pengaturannya sendiri.
        Ringkasan harian mengikuti pengaturan ini.
      </p>
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
      <Button full type="submit" loading={pending}>
        Simpan pengaturan agenda
      </Button>
    </form>
  )
}
export function AgendaSettingsSection({ bookId }: { bookId: string }) {
  const q = useAgendaSettings(bookId)
  const mutations = useAgendaMutations(bookId)
  const push = useAgendaPush(bookId)
  const fail = (e: Error) => showSnackbar(e.message)
  return (
    <section className="section" aria-labelledby="agenda-settings">
      <h2 id="agenda-settings" className="h2">
        Agenda dan pengingat
      </h2>
      <div className="card">
        <p className="row-sub">Agenda dan pengaturan ini milik kamu dalam buku yang sedang dibuka.</p>
        {push.status.data === "enabled" ? (
          <Button
            variant="soft"
            loading={push.disable.isPending}
            onClick={() => push.disable.mutate(undefined, { onError: fail })}
          >
            Matikan notifikasi di HP ini
          </Button>
        ) : (
          <Button
            variant="soft"
            loading={push.enable.isPending}
            disabled={push.status.data === "unsupported"}
            onClick={() => push.enable.mutate(undefined, { onError: fail })}
          >
            Aktifkan notifikasi di HP ini
          </Button>
        )}
        <p className="field-hint">
          Di iPhone, tambahkan Vynance ke Home Screen lalu buka dari sana. Notifikasi memerlukan internet dan mengikuti
          pengaturan HP. Mengaktifkan atau mematikan berlaku untuk semua buku di perangkat ini.
        </p>
        {push.status.data === "denied" ? (
          <p role="status" className="field-hint">
            Notifikasi diblokir. Izinkan melalui pengaturan browser HP.
          </p>
        ) : null}
        {q.isPending ? <Skeleton rows={3} /> : null}
        {q.isError ? (
          <ErrorState
            message="Pengaturan agenda gagal dimuat."
            onRetry={() => void q.refetch()}
            retrying={q.isFetching}
          />
        ) : null}
        {q.data ? (
          <SettingsForm
            key={JSON.stringify(q.data)}
            initial={q.data}
            pending={mutations.settings.isPending}
            onSave={(v) =>
              mutations.settings.mutate(v, {
                onSuccess: () => showSnackbar("Pengaturan agenda disimpan"),
                onError: fail,
              })
            }
          />
        ) : null}
      </div>
    </section>
  )
}
