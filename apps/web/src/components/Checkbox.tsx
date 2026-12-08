import { useId } from "react"
import { Icon } from "./Icon"
import "./checkbox.css"
export function Checkbox({
  label,
  checked,
  onChange,
  disabled = false,
}: {
  label: string
  checked: boolean
  onChange: () => void
  disabled?: boolean
}) {
  return (
    <label className="check-control">
      <input type="checkbox" checked={checked} onChange={onChange} disabled={disabled} />
      <span className="check-box" aria-hidden="true">
        {checked ? <Icon name="check" size={16} /> : null}
      </span>
      <span className="sr-only">{label}</span>
    </label>
  )
}

type CheckboxFieldProps = { label: string; hint?: string; checked: boolean; onChange: (checked: boolean) => void }

/** Checkbox dengan label terlihat: seluruh baris bisa diketuk (target ≥ 44 px), keterangan dibacakan pembaca layar. */
export function CheckboxField({ label, hint, checked, onChange }: CheckboxFieldProps) {
  const hintId = useId()
  return (
    <label className="check-field">
      <span className="check-control">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-describedby={hint ? hintId : undefined}
        />
        <span className="check-box" aria-hidden="true">
          {checked ? <Icon name="check" size={16} /> : null}
        </span>
      </span>
      <span className="switch-text">
        <span className="row-title">{label}</span>
        {hint ? (
          <span id={hintId} className="row-sub">
            {hint}
          </span>
        ) : null}
      </span>
    </label>
  )
}
