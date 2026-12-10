// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useId, type ReactNode } from 'react';
import { cn } from '../lib/utils.js';
import type { FieldSlots } from './Field.js';
import type { FieldBinding } from './useHodorForm.js';

export interface GatedFieldProps {
  /** The gate's statement ("Schedule for later"). */
  label: string;
  /** form.bind of the boolean that owns the gate. */
  gate: FieldBinding<boolean>;
  /**
   * Reset the dependent fields to their gate-off values — called every time
   * the gate closes, so a submit never carries stale hidden values (the
   * scheduledFor bug class). Required on purpose: the discipline is the
   * point, not the disclosure.
   */
  onClose: () => void;
  help?: string;
  /** Keep the accessible label, stop drawing it (see FieldChromeContract). */
  hideLabel?: boolean;
  disabled?: boolean;
  /** See FieldChromeContract — the same two props, the same slot names. */
  className?: string;
  classNames?: FieldSlots;
  /** The dependent fields; rendered only while the gate is on. */
  children: ReactNode;
}

/**
 * The optional-section composite: a checkbox that reveals dependent fields
 * and, crucially, resets them when it closes. Model the requiredness in the
 * schema, not here — a discriminated union or .superRefine expressing
 * "gate on ⇒ field required" keeps validity in the single source of truth,
 * and a closed gate then has no errors to show by construction.
 */
export function GatedFieldBase({
  label,
  hideLabel,
  gate,
  onClose,
  help,
  disabled,
  children,
  className,
  classNames,
}: GatedFieldProps) {
  const id = useId();
  const regionId = `${id}-region`;
  return (
    <div className={cn('grid gap-[var(--field-gap)]', className)}>
      <label
        htmlFor={id}
        className={cn('flex items-start gap-2 text-sm text-field-fg', classNames?.label)}
      >
        <input
          id={id}
          type="checkbox"
          className={cn(
            'mt-0.5 h-4 w-4 rounded border-field-border accent-[var(--primary)]',
            classNames?.control,
          )}
          checked={gate.value}
          disabled={disabled}
          aria-expanded={gate.value}
          aria-controls={regionId}
          onChange={(e) => {
            gate.onChange(e.target.checked);
            if (!e.target.checked) onClose();
          }}
        />
        {/* sr-only on the text, not on the <label>: it wraps the input. */}
        <span className={hideLabel ? 'sr-only' : undefined}>
          {label}
          {help ? (
            <span className={cn('block text-xs text-field-help', classNames?.help)}>{help}</span>
          ) : null}
        </span>
      </label>
      {gate.value ? (
        <div id={regionId} className="grid gap-[var(--field-gap)] pl-6">
          {children}
        </div>
      ) : null}
      {gate.error ? (
        <p className={cn('text-xs text-field-error', classNames?.error)}>{gate.error}</p>
      ) : null}
    </div>
  );
}
