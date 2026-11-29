import { type SelectHTMLAttributes, useId } from "react"
import { Icon } from "./Icon"

type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "className"> & { label?: string }

/** Native picker behavior with a shared, inset chevron and reserved text space. */
export function Select({ children, label, id: providedId, ...props }: SelectProps) {
  const generatedId = useId()
  const id = providedId ?? generatedId
  const control = (
    <span className="field-select">
      <select {...props} id={id} className="field-input">
        {children}
      </select>
      <Icon name="chev_d" size={18} />
    </span>
  )
  return label ? (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {control}
    </div>
  ) : (
    control
  )
}
