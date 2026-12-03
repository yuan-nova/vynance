import type { IconName } from "@vynance/shared"
import { type InputHTMLAttributes, useId } from "react"
import { Icon } from "./Icon"

type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "id"> & {
  label: string
  error?: string
  hint?: string
}

// Pemilih bawaan (tanggal/bulan/jam) memakai ikon sendiri dengan jarak tepi yang sama dengan Select.
const PICKER_ICON: Record<string, IconName | undefined> = {
  date: "cal",
  month: "cal",
  "datetime-local": "cal",
  time: "clock",
}

/** Kolom isian 48 px, label di atas, font 16 px, error lewat aria-describedby (DS-FORM-01). */
export function TextField({ label, error, hint, autoFocus, ...rest }: TextFieldProps) {
  const id = useId()
  const describedBy = [error ? `${id}-err` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined
  const input = (
    <input
      {...rest}
      id={id}
      data-autofocus={autoFocus || undefined}
      className="field-input"
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy}
    />
  )
  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {PICKER_ICON[rest.type ?? ""] ? (
        <span className="field-date">
          {input}
          <Icon name={PICKER_ICON[rest.type ?? ""] ?? "cal"} />
        </span>
      ) : (
        input
      )}
      {hint && !error ? (
        <p id={`${id}-hint`} className="field-hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-err`} className="field-error">
          {error}
        </p>
      ) : null}
    </div>
  )
}
