// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { cn } from '../lib/utils.js';
import { Field, fieldControlClass, type FieldChromeContract } from './Field.js';

export interface TextFieldProps extends FieldChromeContract {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  type?: 'text' | 'email' | 'url' | 'search' | 'tel';
  placeholder?: string;
  autoFocus?: boolean;
  maxLength?: number;
  ok?: string | undefined;
}

export function TextFieldBase({
  label,
  hideLabel,
  className,
  classNames,
  value,
  onChange,
  onBlur,
  type = 'text',
  placeholder,
  help,
  subLabel,
  required,
  disabled,
  autoFocus,
  maxLength,
  error,
  ok,
}: TextFieldProps) {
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
      ok={ok}
    >
      {(a11y) => (
        <input
          {...a11y}
          type={type}
          className={cn(fieldControlClass, classNames?.control)}
          value={value}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          // `autoFocus` is a prop a caller opts into deliberately (Login and
          // Forgot pass it on the single field of a one-field task) — never
          // a default this component reaches for on its own. The rule is
          // right about an unconditional autofocus; that isn't what this is.
          // biome-ignore lint/a11y/noAutofocus: caller-driven, not a default
          autoFocus={autoFocus}
          maxLength={maxLength}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
        />
      )}
    </Field>
  );
}
