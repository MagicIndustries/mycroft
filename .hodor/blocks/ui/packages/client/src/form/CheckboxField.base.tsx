// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useId } from 'react';
import { cn } from '../lib/utils.js';
import type { FieldChromeContract } from './Field.js';

export interface CheckboxFieldProps extends FieldChromeContract {
  /** Mandatory here: a checkbox with no label is an unlabelled control. */
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** Label-on-the-right layout — checkboxes read as statements, not fields. */
export function CheckboxFieldBase({
  label,
  hideLabel,
  subLabel,
  checked,
  onChange,
  help,
  disabled,
  error,
  className,
  classNames,
}: CheckboxFieldProps) {
  const id = useId();
  // Same id convention and wiring as Field.base.tsx — this field wraps its
  // input in the label rather than composing Field, so the association is
  // made by hand here.
  const helpId = help ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, helpId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cn('grid gap-[var(--field-gap)]', className)}>
      <label
        htmlFor={id}
        className={cn('flex items-start gap-2 text-sm text-field-label', classNames?.label)}
      >
        <input
          id={id}
          type="checkbox"
          className={cn(
            'mt-0.5 h-4 w-4 rounded border-field-border accent-[var(--primary)]',
            classNames?.control,
          )}
          checked={checked}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.checked)}
        />
        {/* sr-only on the text, not on the <label> — the label wraps the
            input here, so hiding it would hide the checkbox itself. The
            control keeps its accessible name either way. */}
        <span className={hideLabel ? 'sr-only' : undefined}>
          {label}
          {/* Inside the name, deliberately — a subLabel says WHICH field this
              is. `help` is not: it moved out below in 0.35.0, because a hint
              rendered inside the label folds itself into the control's
              accessible name ("Notify me Sends an email each time", read as
              one name). Same fix SwitchField had in 0.31.0. */}
          {subLabel ? (
            <>
              {/* A REAL space, not just the margin. Accessible-name
                  computation concatenates element children without inserting
                  whitespace, so `ml-2` alone gives "Slugthe URL segment" in a
                  browser — measured in Chromium, and invisible to jsdom,
                  whose accname helper adds a space of its own. */}{' '}
              <span className={cn('ml-2 font-normal text-field-help', classNames?.subLabel)}>
                {subLabel}
              </span>
            </>
          ) : null}
        </span>
      </label>
      {error ? (
        <p id={errorId} className={cn('text-xs text-field-error', classNames?.error)}>
          {error}
        </p>
      ) : null}
      {help ? (
        <p id={helpId} className={cn('text-xs text-field-help', classNames?.help)}>
          {help}
        </p>
      ) : null}
    </div>
  );
}
