// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useId } from 'react';
import { cn } from '../lib/utils.js';
import type { FieldChromeContract } from './Field.js';

export interface SwitchFieldProps extends FieldChromeContract {
  /** Mandatory here: a switch with no label is an unlabelled control. */
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/**
 * Hand-rolled headless switch: a real button with role=switch (WAI-ARIA).
 *
 * The thumb needs an explicit `left-0.5` — with only `top-0.5` set, the
 * browser falls back to a "static position" for the other axis that is
 * NOT the track's left edge (confirmed live: it lands flush against the
 * right side), so the checked state's `translate-x-4` slid it straight
 * out past the track's own right edge instead of sliding across it.
 * `left-0.5` anchors the rest (unchecked) position explicitly; `translate-x-4`
 * then slides exactly one thumb-width across from there, landing with the
 * same 2px inset on the opposite side. The thumb uses `bg-foreground` (not
 * `bg-background`) because it must read against BOTH track colors —
 * `bg-field-border` (unchecked) and `bg-primary` (checked) — and
 * `--background` sits too close to `--field-border` in the dark theme to
 * stay visible at all; `--foreground` contrasts with both track colors in
 * both themes (it's the token every theme already keeps distinct from
 * every surface color, by design).
 */
export function SwitchFieldBase({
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
}: SwitchFieldProps) {
  const id = useId();
  // Same id convention and wiring as Field.base.tsx. The switch is hand-rolled
  // rather than composed from Field (a button with role=switch, laid out
  // beside its label rather than under it), so the association has to be made
  // here — and until 0.31.0 it was not made at all: `help` rendered as a span
  // INSIDE the <label>, which folds the hint into the control's accessible
  // NAME. A screen reader read "Live Visible to readers immediately, switch,
  // on" as one name, where every other field in the kit reads the hint as a
  // description. Nothing failed, because a hint in the name still gets spoken.
  const helpId = help ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, helpId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cn('grid gap-[var(--field-gap)]', className)}>
      <div className="flex items-center justify-between gap-4">
        <label
          htmlFor={id}
          className={cn(
            hideLabel ? 'sr-only' : 'text-[13px] font-semibold tracking-[0.01em] text-field-label',
            classNames?.label,
          )}
        >
          {label}
          {/* Inside the name: a subLabel says WHICH field this is. Contrast
              with `help`, which moved OUT of this label in 0.31.0 precisely
              because a hint is a description, not part of the name. */}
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
        </label>
        <button
          id={id}
          type="button"
          role="switch"
          aria-checked={checked}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onClick={() => onChange(!checked)}
          className={cn(
            'relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-60',
            checked ? 'bg-primary' : 'bg-field-border',
            classNames?.control,
          )}
        >
          <span
            className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-foreground shadow transition-transform ${
              checked ? 'translate-x-4' : 'translate-x-0'
            }`}
          />
        </button>
      </div>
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
