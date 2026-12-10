// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { Slider } from '@base-ui-components/react/slider';
import { cn } from '../lib/utils.js';
import { Field, type FieldChromeContract } from './Field.js';

export interface SliderFieldProps extends FieldChromeContract {
  /** Bounded numeric choice — the range is the point (volume, priority, %). */
  value: number;
  onChange: (value: number) => void;
  onBlur?: () => void;
  min: number;
  max: number;
  step?: number;
  /** Renders beside the track; defaults to the raw number. */
  format?: (value: number) => string;
}

/**
 * Bounded numeric choice on Base UI's Slider (keyboard: arrows step,
 * Home/End clamp — the primitive owns the ARIA). A slider without a
 * readout is a guessing game, so the current value always renders.
 */
export function SliderFieldBase({
  label,
  hideLabel,
  className,
  classNames,
  value,
  onChange,
  onBlur,
  min,
  max,
  step = 1,
  format,
  help,
  subLabel,
  required,
  disabled,
  error,
}: SliderFieldProps) {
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
        <div className={cn('flex items-center gap-3', classNames?.control)}>
          <Slider.Root
            value={value}
            onValueChange={(next) => onChange(Array.isArray(next) ? (next[0] ?? min) : next)}
            onValueCommitted={() => onBlur?.()}
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            className="flex-1"
          >
            <Slider.Control className="flex h-5 w-full touch-none items-center">
              <Slider.Track className="h-1.5 w-full rounded-full bg-field-border">
                <Slider.Indicator className="rounded-full bg-[var(--primary)]" />
                <Slider.Thumb
                  id={a11y.id}
                  aria-invalid={a11y['aria-invalid']}
                  aria-describedby={a11y['aria-describedby']}
                  className="h-4 w-4 rounded-full bg-[var(--primary)] shadow outline-none focus-visible:ring-2 focus-visible:ring-field-ring/40"
                />
              </Slider.Track>
            </Slider.Control>
          </Slider.Root>
          <output
            className="min-w-10 text-right font-mono text-sm text-field-fg"
            aria-hidden="true"
          >
            {format ? format(value) : value}
          </output>
        </div>
      )}
    </Field>
  );
}
