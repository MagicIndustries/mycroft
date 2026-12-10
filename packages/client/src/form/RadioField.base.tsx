// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useId } from 'react';
import { cn } from '../lib/utils.js';
import { Field, type FieldChromeContract } from './Field.js';
import { normalizeOptions, type SelectOption } from './fieldGlue.js';

export interface RadioFieldProps extends FieldChromeContract {
  value: string;
  onChange: (value: string) => void;
  /** Same shape SelectField takes, normalised the same way. */
  options: ReadonlyArray<string | SelectOption>;
  onBlur?: () => void;
  /**
   * `stacked` (default) is what a settings screen wants; `inline` is what a
   * compact one-line row wants — the case that filed this field, where the
   * alternative was a dropdown that hid all three choices behind a click.
   */
  orientation?: 'stacked' | 'inline';
  /**
   * The radios' shared `name`. Defaults to a generated one, which is right
   * unless the group is inside a real `<form>` that posts natively and needs
   * a stable key.
   */
  name?: string;
}

/**
 * Single-choice-from-a-few, with every option visible.
 *
 * The kit had twenty fields and no radio group, which left one common control
 * an app could not build without either changing the interaction (reach for
 * `SelectField` and hide the choices behind a click) or suppressing the forms
 * lint to hand-roll `<input type="radio">`. `RadioField` is shaped as a
 * drop-in alternative to `SelectField` — same `options`, same value contract —
 * so the choice between them is about the screen rather than about what the
 * kit happens to offer.
 *
 * Accessibility notes, since a group of controls does not fit the
 * single-control chrome the rest of the kit uses:
 *
 * - the group is a `role="radiogroup"` named by the field's own label, so the
 *   name survives `hideLabel` (which only stops the label being drawn);
 * - the field's `<label for>` targets the FIRST radio, so clicking the field
 *   label moves focus into the group rather than nowhere;
 * - each option carries its own native `<label>`, so option text is clickable
 *   and arrow-key navigation is the browser's, not ours.
 */
export function RadioFieldBase({
  label,
  hideLabel,
  className,
  classNames,
  value,
  onChange,
  onBlur,
  options,
  orientation = 'stacked',
  name,
  help,
  subLabel,
  required,
  disabled,
  error,
}: RadioFieldProps) {
  const generatedName = useId();
  const groupName = name ?? generatedName;
  const items = normalizeOptions(options);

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
        <div
          role="radiogroup"
          {...(label ? { 'aria-label': label } : {})}
          aria-describedby={a11y['aria-describedby']}
          aria-invalid={a11y['aria-invalid']}
          onBlur={onBlur}
          className={cn(
            'flex',
            orientation === 'inline' ? 'flex-wrap items-center gap-4' : 'flex-col gap-2',
            classNames?.control,
          )}
        >
          {items.map((option, index) => (
            <label
              key={option.value}
              className={cn(
                'flex items-center gap-2 text-sm text-field-fg',
                disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
              )}
            >
              <input
                // Only the first radio takes the Field's id: that is what the
                // field's own <label for> points at, and an id is one element's.
                {...(index === 0 ? { id: a11y.id } : {})}
                type="radio"
                className="h-4 w-4 border-field-border accent-[var(--primary)]"
                name={groupName}
                value={option.value}
                checked={value === option.value}
                disabled={disabled}
                required={required}
                onChange={() => onChange(option.value)}
              />
              {option.label}
            </label>
          ))}
        </div>
      )}
    </Field>
  );
}
