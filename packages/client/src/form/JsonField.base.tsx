// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useEffect, useRef, useState } from 'react';
import { cn } from '../lib/utils.js';
import { Field, fieldControlClass, type FieldChromeContract } from './Field.js';
import { jsonTextFromValue, valueFromJsonText } from './fieldGlue.js';

export interface JsonFieldProps extends FieldChromeContract {
  /** The parsed value (object/array/primitive/undefined) — a json-kind
   * model field's base zod is generic (z.unknown()), so this control owns
   * JSON syntax; shape validation is still the owned .schemas.ts's job. */
  value: unknown;
  onChange: (value: unknown) => void;
  onBlur?: () => void;
  rows?: number;
  placeholder?: string;
}

/**
 * Raw-JSON textarea for a `json`-kind field (docs: forms). Text is buffered
 * locally so an in-progress edit (an incomplete `{"a":` mid-keystroke)
 * never gets clobbered by a re-stringified `value` prop; onChange only
 * fires once the buffer parses, so the bound value is always real JSON (or
 * undefined for a blank field) — never a raw string. An unparseable edit
 * stays local and surfaces its own inline error alongside any server one.
 */
export function JsonFieldBase({
  label,
  hideLabel,
  className,
  classNames,
  value,
  onChange,
  onBlur,
  rows = 8,
  placeholder,
  help,
  subLabel,
  required,
  disabled,
  error,
}: JsonFieldProps) {
  const [text, setText] = useState(() => jsonTextFromValue(value));
  const [parseError, setParseError] = useState<string | undefined>(undefined);
  // Only re-sync from an external value change (e.g. the edit-record load
  // resolving after mount) — never on our own keystrokes, which already
  // drive `value` via onChange and would otherwise stringify-and-clobber.
  const last = useRef(value);

  useEffect(() => {
    if (value === last.current) return;
    last.current = value;
    setText(jsonTextFromValue(value));
    setParseError(undefined);
  }, [value]);

  const handleChange = (next: string) => {
    setText(next);
    const parsed = valueFromJsonText(next);
    if (parsed.ok) {
      setParseError(undefined);
      last.current = parsed.value;
      onChange(parsed.value);
    } else {
      setParseError('Invalid JSON');
    }
  };

  return (
    <Field
      className={className}
      classNames={classNames}
      label={label}
      hideLabel={hideLabel}
      help={help}
      subLabel={subLabel}
      required={required}
      error={error ?? parseError}
    >
      {(a11y) => (
        <textarea
          {...a11y}
          className={cn(fieldControlClass, 'font-mono text-sm', classNames?.control)}
          value={text}
          rows={rows}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          spellCheck={false}
          onChange={(e) => handleChange(e.target.value)}
          onBlur={onBlur}
        />
      )}
    </Field>
  );
}
