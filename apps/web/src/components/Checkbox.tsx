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
