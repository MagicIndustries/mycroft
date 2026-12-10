// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useId, type ReactNode } from 'react';
import { cn } from '../lib/utils.js';

/**
 * The parts of a field a caller may restyle, by name.
 *
 * Deliberately bounded: these are the regions `Field` renders, plus the
 * control's OUTER element. A control's internals — SwitchField's track and
 * thumb, ChipsField's individual chips, SliderField's fill — are NOT here,
 * and that is what keeps the seam a promise the kit can actually keep. Every
 * name in this interface is a structural commitment across releases; the
 * elements below it are free to change.
 */
export interface FieldSlots {
  label?: string;
  /** The subLabel span, which lives INSIDE the label element. */
  subLabel?: string;
  /** The control's outer element (the input, or the wrapper of a composite). */
  control?: string;
  help?: string;
  error?: string;
  ok?: string;
}

/**
 * The chrome every kit field accepts. Not optional for the AUTHOR — only for
 * the caller: every field's props interface extends this, so a field that
 * forgets a member fails to compile in the block rather than in an app six
 * months later. `scripts/check-field-chrome.mjs` guards the other half —
 * declaring the props and then ignoring them.
 *
 * The law: a kit component renders nothing the caller cannot turn off, and
 * hides nothing the caller cannot reach. Chrome is a default, never a decree.
 */
export interface FieldChromeContract {
  label?: string;
  /**
   * Keep the accessible label, stop drawing it — for a filter bar or toolbar
   * where the surrounding row already names the control and a stacked label
   * breaks alignment. The `<label for>` is still rendered (`sr-only`), so the
   * control keeps its accessible name; this is NOT the same as omitting the
   * label, which leaves the control unnamed.
   */
  hideLabel?: boolean;
  help?: string;
  /**
   * Text that says what this field IS, rendered beside the label and part of
   * the field's accessible NAME.
   *
   * Not a second `help`, and the difference is semantic rather than
   * positional. `help` explains how to use the control and is wired through
   * `aria-describedby`, so it is announced AFTER the control — right for a
   * hint, wrong for text that qualifies the label. A scoring row reading
   * "Casual — plays with Vulcan, tinkers" is naming which row this is; put
   * that in `help` and a sighted reader sees it under the slider while a
   * screen-reader user hears it last, detached from the name it belongs to.
   *
   * NOTE the deliberate contrast with `SwitchField`, whose `help` used to
   * render inside its `<label>` and was fixed in 0.31.0 for folding a hint
   * into the control's name. Same mechanism, opposite correctness: a
   * description does not belong in the name, and a qualifier does. Keep both
   * as they are.
   *
   * Keep it short — it is spoken as part of the name every time the control
   * is reached. A sentence belongs in `help`.
   */
  subLabel?: string;
  required?: boolean;
  disabled?: boolean;
  error?: string | undefined;
  /**
   * Merged onto the field's outermost element — the field's place in ITS
   * layout, which is the app's business rather than the kit's.
   */
  className?: string;
  /**
   * Merged onto the named regions. Merging, not replacing: the kit's classes
   * stay and a genuine conflict resolves in the caller's favour through
   * tailwind-merge rather than a specificity war.
   *
   * This is the reach half of the law. An app whose design calls for a
   * differently-shaped control — a filter chip, a toggle in a list header —
   * used to have no option but a raw element, which meant losing every piece
   * of accessibility the kit encodes along with the styling it did not want.
   */
  classNames?: FieldSlots;
}

/**
 * What Field itself renders. `disabled` is omitted on purpose: it belongs to
 * the control each field renders, not to the chrome around it, and a prop
 * accepted here that did nothing would be its own trap.
 */
export interface FieldChromeProps extends Omit<FieldChromeContract, 'disabled'> {
  /** Positive inline feedback (live checks: "available"). */
  ok?: string | undefined;
  /**
   * `classNames.control` is NOT applied here — Field does not render the
   * control, the field's own children callback does, so each field spreads it
   * onto its control element itself. Passing it through the callback was the
   * alternative and is worse: `{...a11y}` is spread directly onto DOM
   * elements all over the kit, so a `className` riding in that object would
   * be clobbered by the field's own `className=` the moment the order was
   * wrong, silently and invisibly.
   */
  /** Renders the control; wire the given a11y props onto the element. */
  children: (control: {
    id: string;
    'aria-invalid': boolean | undefined;
    'aria-describedby': string | undefined;
  }) => ReactNode;
}

/** The shared control look — one string so every field agrees. */
export const fieldControlClassBase =
  'w-full rounded-[var(--field-radius)] border border-field-border bg-field-bg shadow-sm ' +
  'px-[var(--field-pad-x)] py-[var(--field-pad-y)] text-sm text-field-fg ' +
  'placeholder:text-field-placeholder outline-none transition-colors ' +
  'focus:ring-2 focus:ring-field-ring/40 focus:border-field-ring ' +
  'disabled:cursor-not-allowed disabled:opacity-60 ' +
  'aria-invalid:border-field-error aria-invalid:focus:ring-field-error/30';

/** The select chevron — theme-inked, clear of the border (pr-9 pairs with it). */
export function ChevronBase() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-field-placeholder"
    >
      <path
        d="M4.5 6.5 8 10l3.5-3.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * The field chrome every hodor field composes (lfarc's BaseField, lean):
 * label + required marker, the control slot, help text, error/ok line —
 * with the aria wiring (for/id, aria-invalid, aria-describedby) done once
 * here so no field can forget it. Consumes ONLY the L2 form tokens.
 */
export function FieldBase({
  label,
  hideLabel,
  help,
  subLabel,
  required,
  error,
  ok,
  className,
  classNames,
  children,
}: FieldChromeProps) {
  const id = useId();
  const helpId = help ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, helpId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('grid gap-[var(--field-gap)]', className)}>
      {label ? (
        <label
          htmlFor={id}
          className={cn(
            hideLabel ? 'sr-only' : 'text-[13px] font-semibold tracking-[0.01em] text-field-label',
            classNames?.label,
          )}
        >
          {label}
          {required ? <span aria-hidden="true"> *</span> : null}
          {/* INSIDE the label element on purpose: this is part of the field's
              name, so it must be inside what `<label for>` names. Styled
              apart from the label text, not separated from it. */}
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
      ) : null}
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy })}
      {error ? (
        <p id={errorId} className={cn('text-xs text-field-error', classNames?.error)}>
          {error}
        </p>
      ) : ok ? (
        <p className={cn('text-xs text-field-ok', classNames?.ok)}>{ok}</p>
      ) : null}
      {help ? (
        <p id={helpId} className={cn('text-xs text-field-help', classNames?.help)}>
          {help}
        </p>
      ) : null}
    </div>
  );
}
