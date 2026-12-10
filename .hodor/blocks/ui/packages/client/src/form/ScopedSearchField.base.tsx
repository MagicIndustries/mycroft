// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
//
// Upstreamed from emagineer-core's prototype (its PR #51, commit c845502),
// which was written to this block's conventions so the move was a port rather
// than a rewrite. Registry ticket: .scratch/ui-scoped-search-field/01.
//
// ## What it is
//
// One free-text value plus the scope that text applies to, rendered as a
// single joined control: "134 in LDraw", "acme in Organisations".
//
// ## Why it is not ComboboxField
//
// ComboboxField is ONE value with suggestions offered for it. This is TWO
// values that only mean something together — a code is meaningless without
// knowing whose numbering it belongs to, and 134 names a different colour in
// LDraw than it does in BrickLink. Modelling that as one field with a
// filtered option list would lose the distinction and make the scope
// unreadable back out of the value.
//
// ## Why the halves are joined rather than adjacent
//
// Two controls sitting side by side read as two independent filters that
// happen to be near each other. Collapsing the shared border says they are
// one thing, which is what makes "in LDraw" legible as a qualifier on the
// text rather than a filter of its own.
import { cn } from '../lib/utils.js';
import { Chevron, Field, fieldControlClass, type FieldChromeContract } from './Field.js';
import { normalizeOptions, type SelectOption } from './fieldGlue.js';

export interface ScopedSearchFieldProps extends FieldChromeContract {
  /** The free-text half. */
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  /** Which of `scopes` the text currently applies to. */
  scope: string;
  onScopeChange: (scope: string) => void;
  scopes: ReadonlyArray<string | SelectOption>;
  /**
   * Accessible name for the scope selector. The visible `label` names the
   * pair, so without this the selector is unnamed on its own — and "LDraw"
   * with no indication of what LDraw qualifies is not much of a name.
   */
  scopeLabel?: string;
  /**
   * Which end the selector sits at. Default `end` reads the way the pair is
   * spoken — "134 in LDraw" — and is the order the prototype was designed and
   * theme-checked around. `start` is GitHub's order, for a layout that wants
   * the narrowing choice before the typing.
   */
  scopePosition?: 'start' | 'end';
  type?: 'text' | 'search';
  inputMode?: 'text' | 'numeric' | 'search';
  placeholder?: string;
  ok?: string | undefined;
}

/**
 * Two linked values as one control.
 *
 * Deliberately NOT bound as a composite: it takes `value`/`onChange` and
 * `scope`/`onScopeChange` as two pairs, because every use so far is a filter
 * bar holding two pieces of local state rather than a form field. A single
 * `{ text, scope }` value would be a shape no other field in the kit has, and
 * would make the common case destructure for no gain. If a SchemaForm case
 * ever needs one field, that is a wrapper over this, not a change to it.
 *
 * The scope half is a native `<select>` — zero JS and correct on every
 * platform, the same reasoning `SelectField` gives. A long scope list (forty
 * destinations rather than six catalogues) would want a combobox, and that is
 * recorded as a follow-on rather than built for a case that has not appeared:
 * its popup portals out of the joined border this field exists to draw, so it
 * is a real design question and not a swap.
 */
export function ScopedSearchFieldBase({
  label,
  hideLabel,
  className,
  classNames,
  value,
  onChange,
  onBlur,
  scope,
  onScopeChange,
  scopes,
  scopeLabel = 'Search scope',
  scopePosition = 'end',
  type = 'search',
  inputMode,
  placeholder,
  help,
  subLabel,
  required,
  disabled,
  error,
  ok,
}: ScopedSearchFieldProps) {
  const atStart = scopePosition === 'start';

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
      ok={ok}
    >
      {(a11y) => {
        const text = (
          <input
            {...a11y}
            type={type}
            inputMode={inputMode}
            // relative + focus:z-10 so the focus ring paints over the
            // neighbour's border instead of being clipped by it.
            className={cn(
              fieldControlClass,
              'relative min-w-0 flex-1 focus:z-10',
              atStart ? '-ml-px rounded-l-none' : 'rounded-r-none',
              classNames?.control,
            )}
            value={value}
            placeholder={placeholder}
            required={required}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            onBlur={onBlur}
          />
        );
        const selector = (
          <span className="relative shrink-0">
            <select
              aria-label={scopeLabel}
              aria-invalid={a11y['aria-invalid']}
              // -ml-px collapses the two borders into one shared edge; at the
              // start end the input carries it instead, so the pair always
              // shares exactly one border rather than two or none.
              className={cn(
                fieldControlClass,
                'relative w-auto cursor-pointer appearance-none pr-9 focus:z-10',
                atStart ? 'rounded-r-none' : '-ml-px rounded-l-none',
              )}
              value={scope}
              disabled={disabled}
              onChange={(e) => onScopeChange(e.target.value)}
            >
              {normalizeOptions(scopes).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <Chevron />
          </span>
        );

        return (
          <span className="flex w-full">
            {atStart ? selector : text}
            {atStart ? text : selector}
          </span>
        );
      }}
    </Field>
  );
}
