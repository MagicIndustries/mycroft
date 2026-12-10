// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { cn } from '../lib/utils.js';
import { Field, fieldControlClass, type FieldChromeContract } from './Field.js';

export interface TextareaFieldProps extends FieldChromeContract {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  rows?: number;
  /** Monospace body (markdown editors and friends). */
  mono?: boolean;
  placeholder?: string;
}

export function TextareaFieldBase({
  label,
  hideLabel,
  className,
  classNames,
  value,
  onChange,
  onBlur,
  rows = 4,
  mono,
  placeholder,
  help,
  subLabel,
  required,
  disabled,
  error,
}: TextareaFieldProps) {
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
        <textarea
          {...a11y}
          className={cn(fieldControlClass, mono && 'font-mono', classNames?.control)}
          value={value}
          rows={rows}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
        />
      )}
    </Field>
  );
}
