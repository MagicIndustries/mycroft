// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { cn } from '../lib/utils.js';
import { Chevron, Field, fieldControlClass, type FieldChromeContract } from './Field.js';
import { normalizeOptions, type SelectOption } from './fieldGlue.js';

export interface SelectFieldProps extends FieldChromeContract {
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<string | SelectOption>;
  placeholder?: string;
  /**
   * Let the placeholder option be chosen again, not just shown before a
   * first choice. A nullable field needs it: with the placeholder disabled
   * (the default, and right for a required field) picking a value once is
   * irreversible — there is no way back to "not set" without reloading the
   * form.
   */
  clearable?: boolean;
}

/** Native select — zero JS, correct on every platform. */
export function SelectFieldBase({
  label,
  hideLabel,
  className,
  classNames,
  value,
  onChange,
  options,
  placeholder,
  clearable,
  help,
  subLabel,
  required,
  disabled,
  error,
}: SelectFieldProps) {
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
            value={value}
            required={required}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
          >
            {placeholder !== undefined ? (
              <option value="" disabled={!clearable}>
                {placeholder}
              </option>
            ) : null}
            {normalizeOptions(options).map((option) => (
              <option key={option.value} value={option.value}>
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
