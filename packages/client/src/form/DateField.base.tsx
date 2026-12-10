// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { cn } from '../lib/utils.js';
import { Field, fieldControlClass, type FieldChromeContract } from './Field.js';
import { fromDateInput, toDateInput } from './fieldGlue.js';

export interface DateFieldProps extends FieldChromeContract {
  value: Date | null;
  onChange: (value: Date | null) => void;
  onBlur?: () => void;
  /** 'date' (default) or 'datetime' (datetime-local input). */
  mode?: 'date' | 'datetime';
}

/** Native date/datetime-local — the platform picker, Date⇄string glued. */
export function DateFieldBase({
  label,
  hideLabel,
  className,
  classNames,
  value,
  onChange,
  onBlur,
  mode = 'date',
  help,
  subLabel,
  required,
  disabled,
  error,
}: DateFieldProps) {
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
        <input
          {...a11y}
          type={mode === 'date' ? 'date' : 'datetime-local'}
          className={cn(fieldControlClass, classNames?.control)}
          value={toDateInput(value, mode)}
          required={required}
          disabled={disabled}
          onChange={(e) => onChange(fromDateInput(e.target.value))}
          onBlur={onBlur}
        />
      )}
    </Field>
  );
}
