// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useEffect, useRef, useState } from 'react';
import { cn } from '../lib/utils.js';
import { Field, fieldControlClass, type FieldChromeContract } from './Field.js';
import { slugify } from './fieldGlue.js';

export interface SlugCheckState {
  status: 'idle' | 'checking' | 'ok' | 'taken';
  message?: string;
}

export interface SlugFieldProps extends FieldChromeContract {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  /** The source value (usually the title) — followed until hand-edited. */
  suggestFrom?: string;
  /** Override the derivation (defaults to the kit slugify). */
  slugifyFn?: (source: string) => string;
  /** Live uniqueness state (HodorForm wires this to the checks route). */
  check?: SlugCheckState;
}

/**
 * lfarc's suggestFromKey, minus Formik: the slug follows the source field
 * until the user takes it over; clearing it (or the refresh button)
 * re-enables following. Live check feedback renders inline.
 */
export function SlugFieldBase({
  label = 'Slug',
  hideLabel,
  className,
  classNames,
  value,
  onChange,
  onBlur,
  suggestFrom,
  slugifyFn = slugify,
  check,
  help,
  subLabel,
  required,
  disabled,
  error,
}: SlugFieldProps) {
  const current = value ?? '';
  const [locked, setLocked] = useState(current !== '' && current !== slugifyFn(suggestFrom ?? ''));
  const source = useRef(suggestFrom);

  useEffect(() => {
    if (suggestFrom === source.current) return;
    source.current = suggestFrom;
    if (!locked && suggestFrom !== undefined) onChange(slugifyFn(suggestFrom));
  }, [suggestFrom, locked, onChange, slugifyFn]);

  const checkError = check?.status === 'taken' ? (check.message ?? 'Already taken') : undefined;
  const checkOk = check?.status === 'ok' ? (check.message ?? 'Available') : undefined;

  return (
    <Field
      className={className}
      classNames={classNames}
      label={label}
      hideLabel={hideLabel}
      help={help}
      subLabel={subLabel}
      required={required}
      error={error ?? checkError}
      ok={checkOk}
    >
      {(a11y) => (
        <div className="relative">
          <input
            {...a11y}
            type="text"
            className={cn(fieldControlClass, 'pr-20 font-mono', classNames?.control)}
            value={current}
            required={required}
            disabled={disabled}
            onChange={(e) => {
              const next = e.target.value;
              setLocked(next !== '');
              onChange(next);
            }}
            onBlur={onBlur}
          />
          <span className="absolute inset-y-0 right-2 flex items-center gap-2 text-xs">
            {check?.status === 'checking' ? <span className="text-field-help">…</span> : null}
            {suggestFrom !== undefined && locked ? (
              <button
                type="button"
                className="text-field-help hover:text-field-fg"
                title="Re-derive from the source field"
                onClick={() => {
                  setLocked(false);
                  onChange(slugifyFn(suggestFrom));
                }}
              >
                ↺
              </button>
            ) : null}
          </span>
        </div>
      )}
    </Field>
  );
}
