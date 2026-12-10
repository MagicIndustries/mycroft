// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { cn } from '../lib/utils.js';
import { Field, fieldControlClass, type FieldChromeContract } from './Field.js';

/**
 * A number that is a STRING all the way to the wire.
 *
 * A `numeric`/`decimal` column exists instead of `real` precisely so a money
 * amount survives storage and transit without an IEEE-754 rounding error, so
 * the generated schema types it `z.string()` and the column carries no
 * `{ mode: 'number' }`. Correct, and it cost the admin form every numeric
 * affordance: the control was a plain text box, because the form kit keys off
 * JSON Schema `type: 'number'` and a string schema does not carry one
 * (.scratch/record-view/issues/04).
 *
 * So this reads and edits like a number — right-aligned, numeric keyboard,
 * arrow-key step, non-numeric keystrokes refused — and never converts. The
 * value that leaves is the characters the person typed, which is the whole
 * point: `0.10` must not come back as `0.1`, and `9007199254740993.01` must
 * not come back as something else entirely.
 *
 * `type="text"`, deliberately, not `type="number"`: a number input hands back
 * a coerced value and silently accepts `1e3`, and on several browsers reports
 * an empty string for input it considers invalid — losing what was typed.
 */
export interface DecimalFieldProps extends FieldChromeContract {
  value: string | null;
  onChange: (value: string | null) => void;
  onBlur?: () => void;
  /** Arrow-key increment. Defaults to 1; a money field usually wants 0.01. */
  step?: number;
}

/** Optional sign, digits, optional single fractional part. Empty is allowed —
 *  a field being cleared passes through here on its way to null. */
const DECIMAL = /^-?\d*(\.\d*)?$/;

/** Step by keyboard without going through a float where it would show. */
function stepped(value: string | null, by: number): string {
  const current = Number(value ?? '0');
  if (!Number.isFinite(current)) return value ?? '';
  // Match the step's own precision rather than the value's: stepping by 0.01
  // from '1' should read '1.01', and toFixed keeps it off 1.0099999999999998.
  const decimals = (String(by).split('.')[1] ?? '').length;
  return (current + by).toFixed(decimals);
}

export function DecimalFieldBase({
  label,
  hideLabel,
  className,
  classNames,
  value,
  onChange,
  onBlur,
  step = 1,
  help,
  subLabel,
  required,
  disabled,
  error,
}: DecimalFieldProps) {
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
        <input
          {...a11y}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          className={cn(fieldControlClass, 'text-right tabular-nums', classNames?.control)}
          value={value ?? ''}
          required={required}
          disabled={disabled}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
            // The browser does nothing with arrows in a text input, so this is
            // additive: it buys the one affordance a text box loses.
            e.preventDefault();
            onChange(stepped(value, e.key === 'ArrowUp' ? step : -step));
          }}
          onChange={(e) => {
            const next = e.target.value;
            // Refuse the keystroke rather than accept and complain later. An
            // emptied field is null, not '': the column means NULL, and '' in a
            // nullable numeric is the difference between "not set" and a
            // validation error the person cannot see the cause of.
            if (!DECIMAL.test(next)) return;
            onChange(next === '' ? null : next);
          }}
          onBlur={onBlur}
        />
      )}
    </Field>
  );
}
