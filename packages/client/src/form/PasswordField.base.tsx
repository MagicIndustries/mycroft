// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useState } from 'react';
import { cn } from '../lib/utils.js';
import { Field, fieldControlClass, type FieldChromeContract } from './Field.js';

export interface PasswordFieldProps extends FieldChromeContract {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  /** 'new-password' for create/reset forms, 'current-password' for login. */
  autoComplete?: 'new-password' | 'current-password';
  minLength?: number;
}

/** Password input with an owned reveal toggle — no dependency needed. */
export function PasswordFieldBase({
  label = 'Password',
  hideLabel,
  className,
  classNames,
  value,
  onChange,
  onBlur,
  autoComplete = 'new-password',
  minLength,
  help,
  subLabel,
  required,
  disabled,
  error,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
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
        <div className="relative">
          <input
            {...a11y}
            type={visible ? 'text' : 'password'}
            className={cn(fieldControlClass, 'pr-16', classNames?.control)}
            value={value}
            autoComplete={autoComplete}
            minLength={minLength}
            required={required}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            onBlur={onBlur}
          />
          <button
            type="button"
            className="absolute inset-y-0 right-2 text-xs text-field-help hover:text-field-fg"
            aria-pressed={visible}
            onClick={() => setVisible((v) => !v)}
          >
            {visible ? 'Hide' : 'Show'}
          </button>
        </div>
      )}
    </Field>
  );
}
