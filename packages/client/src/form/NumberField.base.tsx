// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { cn } from '../lib/utils.js';
import { Field, fieldControlClass, type FieldChromeContract } from './Field.js';
import { numberFromInput } from './fieldGlue.js';

export interface NumberFieldProps extends FieldChromeContract {
  value: number | null;
  onChange: (value: number | null) => void;
  onBlur?: () => void;
  min?: number;
  max?: number;
  step?: number;
}

export function NumberFieldBase({
  label,
  hideLabel,
  className,
  classNames,
  value,
  onChange,
  onBlur,
  min,
  max,
  step,
  help,
  subLabel,
  required,
  disabled,
  error,
}: NumberFieldProps) {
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
          type="number"
          className={cn(fieldControlClass, classNames?.control)}
          value={value ?? ''}
          min={min}
          max={max}
          step={step}
          required={required}
          disabled={disabled}
          onChange={(e) => onChange(numberFromInput(e.target.value))}
          onBlur={onBlur}
        />
      )}
    </Field>
  );
}
