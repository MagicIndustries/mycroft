// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { cn } from '../lib/utils.js';
import { Chevron, Field, fieldControlClass, type FieldChromeContract } from './Field.js';

export interface RefOption {
  id: number;
  label: string;
}

export interface RefFieldProps extends FieldChromeContract {
  value: number | null;
  onChange: (value: number | null) => void;
  /** Relation rows, usually mapped from a list query: { id, label }. */
  options: ReadonlyArray<RefOption> | undefined;
  placeholder?: string;
}

/** Relation select over a loaded list — the `ref` field's default editor. */
export function RefFieldBase({
  label,
  hideLabel,
  className,
  classNames,
  value,
  onChange,
  options,
  placeholder = 'Choose…',
  help,
  subLabel,
  required,
  disabled,
  error,
}: RefFieldProps) {
  return (
    <Field
      className={className}
      classNames={classNames}
      label={label}
      hideLabel={hideLabel}
      help={help}
      subLabel={subLabel}
      required={required}
      error={error}
    >
      {(a11y) => (
        <span className="relative block">
          <select
            {...a11y}
            className={cn(
              fieldControlClass,
              'cursor-pointer appearance-none pr-9',
              classNames?.control,
            )}
            value={value === null ? '' : String(value)}
            required={required}
            disabled={disabled || options === undefined}
            onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
          >
            <option value="" disabled>
              {options === undefined ? 'Loading…' : placeholder}
            </option>
            {options?.map((option) => (
              <option key={option.id} value={String(option.id)}>
                {option.label}
              </option>
            ))}
          </select>
          <Chevron />
        </span>
      )}
    </Field>
  );
}
