// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useId, useState } from 'react';
import { explodeChips, mergeChips } from './chipSet.js';
import { cn } from '../lib/utils.js';
import { Field, type FieldChromeContract } from './Field.js';

export interface ChipsFieldProps extends FieldChromeContract {
  /** Freeform string set — keywords, aliases, email lists. Not a relation
   *  picker: that's TagsField, whose contract stays number[] of ids. */
  value: string[];
  onChange: (value: string[]) => void;
  onBlur?: () => void;
  /** Refuse a chip by returning the reason; undefined admits it. */
  validate?: (chip: string) => string | undefined;
  /** Optional completions (native datalist — no popup machinery). */
  suggestions?: readonly string[];
  placeholder?: string;
}

/**
 * Type a thing, press Enter (or comma) — it becomes a chip. Paste of a
 * comma/space-separated list explodes into chips; Backspace on an empty
 * input removes the last one. Dedupes case-insensitively via chipSet.ts.
 */
export function ChipsFieldBase({
  label,
  hideLabel,
  className,
  classNames,
  value,
  onChange,
  onBlur,
  validate,
  suggestions,
  placeholder = 'Add…',
  help,
  subLabel,
  required,
  disabled,
  error,
}: ChipsFieldProps) {
  const [draft, setDraft] = useState('');
  const [rejection, setRejection] = useState<string | undefined>(undefined);
  const listId = useId();

  const commit = (raw: string) => {
    const candidates = explodeChips(raw);
    if (candidates.length === 0) return;
    const { chips, rejected } = mergeChips(value, candidates, validate);
    if (chips.length !== value.length) onChange(chips);
    setRejection(rejected[0] ? `${rejected[0].chip}: ${rejected[0].reason}` : undefined);
    setDraft(rejected[0]?.chip ?? '');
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
      error={error ?? rejection}
    >
      {(a11y) => (
        <div
          className={cn(
            'flex min-h-9 w-full flex-wrap items-center gap-1.5 rounded-[var(--field-radius)] border border-field-border bg-field-bg px-2 py-1.5 shadow-sm focus-within:border-field-ring focus-within:ring-2 focus-within:ring-field-ring/40',
            classNames?.control,
          )}
        >
          {value.map((chip) => (
            <span
              key={chip}
              className="flex items-center gap-1 rounded-md bg-accent px-2 py-0.5 text-xs text-accent-foreground"
            >
              {chip}
              <button
                type="button"
                className="text-accent-foreground/60 hover:text-accent-foreground"
                aria-label={`Remove ${chip}`}
                disabled={disabled}
                onClick={() => onChange(value.filter((existing) => existing !== chip))}
              >
                ×
              </button>
            </span>
          ))}
          <input
            id={a11y.id}
            aria-invalid={a11y['aria-invalid']}
            aria-describedby={a11y['aria-describedby']}
            className="min-w-24 flex-1 bg-transparent text-sm text-field-fg outline-none placeholder:text-field-placeholder"
            value={draft}
            placeholder={placeholder}
            disabled={disabled}
            list={suggestions ? listId : undefined}
            onChange={(e) => {
              setRejection(undefined);
              setDraft(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault();
                commit(draft);
              } else if (e.key === 'Backspace' && draft === '' && value.length > 0) {
                onChange(value.slice(0, -1));
              }
            }}
            onPaste={(e) => {
              e.preventDefault();
              commit(e.clipboardData.getData('text'));
            }}
            onBlur={() => {
              commit(draft);
              onBlur?.();
            }}
          />
          {suggestions ? (
            <datalist id={listId}>
              {suggestions.map((suggestion) => (
                <option key={suggestion} value={suggestion} />
              ))}
            </datalist>
          ) : null}
        </div>
      )}
    </Field>
  );
}
