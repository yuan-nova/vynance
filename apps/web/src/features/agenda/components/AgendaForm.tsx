import { type Agenda, type AgendaSettings, type CreateAgendaInput, createAgendaSchema } from "@vynance/shared"
import { type FormEvent, useId, useState } from "react"
import { Button } from "@/components/Button"
import { ChipGroup } from "@/components/ChipGroup"
import { TextField } from "@/components/TextField"
import { ReminderOffsets } from "./ReminderOffsets"

type Props = {
  agenda?: Agenda
  date: string
  settings: AgendaSettings
  pending: boolean
  error?: string
  onSave: (input: CreateAgendaInput) => void
}
export function AgendaForm({ agenda, date, settings, pending, error, onSave }: Props) {
  const [title, setTitle] = useState(agenda?.title ?? "")
  const [note, setNote] = useState(agenda?.note ?? "")
  const [day, setDay] = useState(agenda?.date ?? date)
  const [time, setTime] = useState(agenda?.time ?? "")
  const [kind, setKind] = useState<Agenda["kind"]>(agenda?.kind ?? "activity")
  const [offsets, setOffsets] = useState(agenda?.offsets ?? settings.offsets)
  const [validation, setValidation] = useState("")
  const noteId = useId()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const result = createAgendaSchema.safeParse({ title, note, date: day, time: time || null, kind, offsets })
    if (!result.success) {
      setValidation(result.error.issues[0]?.message ?? "Periksa isian agenda.")
      return
    }
    setValidation("")
    onSave(result.data)
  }
  return (
    <form className="agenda-form" onSubmit={submit}>
      <TextField
        label="Judul agenda"
        value={title}
        required
        maxLength={180}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Contoh: Bayar utang ke Budi"
      />
      <ChipGroup
        label="Jenis agenda"
        value={kind}
        onChange={setKind}
        options={[
          { value: "activity", label: "Kegiatan" },
          { value: "bill", label: "Tagihan" },
          { value: "debt", label: "Utang" },
          { value: "receivable", label: "Piutang" },
        ]}
      />
      <TextField label="Tanggal" type="date" required value={day} onChange={(e) => setDay(e.target.value)} />
      <TextField
        label="Jam (opsional)"
        type="time"
        value={time}
        onChange={(e) => setTime(e.target.value)}
        hint={`Kosongkan untuk agenda sepanjang hari. Zona waktu: ${agenda?.timezone ?? settings.timezone}.`}
      />
      <div className="field">
        <label className="field-label" htmlFor={noteId}>
          Catatan (opsional)
        </label>
        <textarea
          id={noteId}
          className="field-input agenda-note"
          rows={3}
          value={note}
          maxLength={4000}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      {time ? (
        <ReminderOffsets value={offsets} onChange={setOffsets} />
      ) : (
        <p className="field-hint">
          Agenda sepanjang hari masuk ringkasan harian. Pengingat sebelum agenda memerlukan jam.
        </p>
      )}
      {error || validation ? (
        <p role="alert" className="field-error">
          {validation || error}
        </p>
      ) : null}
      <Button type="submit" full loading={pending}>
        Simpan agenda
      </Button>
    </form>
  )
}
