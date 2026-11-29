import { useState } from "react"
import { Button } from "@/components/Button"
import { ChipGroup } from "@/components/ChipGroup"
import { TextField } from "@/components/TextField"

type Props = { value: number[]; onChange: (value: number[]) => void }
export function ReminderOffsets({ value, onChange }: Props) {
  const [amount, setAmount] = useState("30")
  const [unit, setUnit] = useState("minute")
  const minutes = Number(amount) * (unit === "hour" ? 60 : 1)
  return (
    <div className="field">
      <span className="field-label">Ingatkan sebelum agenda</span>
      <div className="chips">
        {value.map((v) => (
          <button
            key={v}
            type="button"
            className="chip chip-danger"
            aria-label={`Hapus pengingat ${v} menit sebelumnya`}
            onClick={() => onChange(value.filter((x) => x !== v))}
          >
            {v % 60 === 0 ? `${v / 60} jam` : `${v} menit`} · Hapus
          </button>
        ))}
      </div>
      {!value.length ? <p className="field-hint">Tanpa pengingat sebelum agenda.</p> : null}
      <div className="agenda-offset-input">
        <TextField
          label="Jumlah"
          type="number"
          min={1}
          max={43200}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <ChipGroup
          label="Satuan"
          options={[
            { value: "minute", label: "Menit" },
            { value: "hour", label: "Jam" },
          ]}
          value={unit}
          onChange={setUnit}
        />
      </div>
      <Button
        variant="ghost"
        disabled={
          !Number.isInteger(minutes) || minutes < 1 || minutes > 43200 || value.includes(minutes) || value.length >= 10
        }
        onClick={() => onChange([...value, minutes].sort((a, b) => b - a))}
      >
        Tambah pengingat
      </Button>
      <p className="field-hint">Maksimal 10 pengingat. Ketuk pengingat untuk menghapusnya.</p>
    </div>
  )
}
