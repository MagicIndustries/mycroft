// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useState } from 'react';
import { cn } from '../lib/utils.js';
import { Field, fieldControlClass, type FieldChromeContract } from './Field.js';
import {
  filterCheckGroups,
  groupCheckState,
  toggleCheckGroup,
  toggleKey,
  type CheckGroup,
} from './groupedSelection.js';

/**
 * The chrome-less core: grouped checkboxes with tri-state group headers
 * (none / indeterminate / all). Compose it inside your own Field chrome
 * when the field frame is already provided (identity's CapabilityPicker).
 */
export function GroupedChecksBase({
  groups,
  value,
  onChange,
  disabled,
  onBlur,
}: {
  groups: ReadonlyArray<CheckGroup>;
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  /** Wired onto every checkbox, not a wrapper: see GroupedCheckboxFieldBase. */
  onBlur?: () => void;
}) {
  const selected = new Set(value);
  const emit = (next: Set<string>) => onChange([...next].sort());

  return (
    <div>
      {groups.map((group) => {
        const state = groupCheckState(selected, group);
        return (
          <fieldset key={group.id} className="mb-4 last:mb-0">
            <legend>
              <label className="flex items-center gap-2 text-sm font-semibold text-field-label">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-field-border accent-[var(--primary)]"
                  checked={state === 'all'}
                  disabled={disabled}
                  ref={(el) => {
                    if (el) el.indeterminate = state === 'some';
                  }}
                  onChange={() => emit(toggleCheckGroup(selected, group))}
                  onBlur={onBlur}
                  aria-label={`All ${group.title}`}
                />
                {group.title}
              </label>
            </legend>
            {group.items.map((item) => (
              <label
                key={item.key}
                className="ml-6 flex items-center gap-2 py-0.5 text-sm text-field-fg"
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-field-border accent-[var(--primary)]"
                  checked={selected.has(item.key)}
                  disabled={disabled}
                  onChange={() => emit(toggleKey(selected, item.key))}
                  onBlur={onBlur}
                />
                {item.label}
                {item.help ? <span className="text-xs text-field-help">{item.help}</span> : null}
              </label>
            ))}
          </fieldset>
        );
      })}
      {groups.length === 0 && <p className="text-sm text-field-help">Nothing to choose.</p>}
    </div>
  );
}

export interface GroupedCheckboxFieldProps extends FieldChromeContract {
  /** Selected keys, sorted on every change. */
  value: string[];
  onChange: (value: string[]) => void;
  onBlur?: () => void;
  groups: ReadonlyArray<CheckGroup> | undefined;
  /** Opt-in filter box over titles/keys/labels/help (filterCheckGroups). */
  filter?: boolean;
  /** Opt-in scroll viewport (a Tailwind max-height class, e.g. 'max-h-96'). */
  maxHeight?: string;
}

/**
 * The kit field: GroupedChecks inside Field chrome, with the filter box
 * and scroll viewport as opt-ins. Value contract is string[] of keys —
 * permission grants, feature flags, column pickers, notification prefs.
 */
export function GroupedCheckboxFieldBase({
  label,
  hideLabel,
  className,
  classNames,
  value,
  onChange,
  onBlur,
  groups,
  filter,
  maxHeight,
  help,
  subLabel,
  required,
  disabled,
  error,
}: GroupedCheckboxFieldProps) {
  const [query, setQuery] = useState('');
  const all = groups ?? [];
  const visible = filter ? filterCheckGroups(all, query) : all;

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
      {() => (
        // No handler here: `noStaticElementInteractions` is right that a div
        // is the wrong place for it. onBlur is wired onto every actual
        // control below instead — the filter input and each checkbox — which
        // fires it in exactly the same cases the old wrapper-level bubble did
        // (blur is not composed the way click is, but React's onBlur is a
        // delegated focusout, so a handler on the container already fired for
        // every descendant blur; moving it down changes nothing observable).
        <div className={cn('grid gap-[var(--field-gap)]', classNames?.control)}>
          {filter ? (
            <input
              type="search"
              className={fieldControlClass}
              placeholder="Filter…"
              aria-label={label ? `Filter ${label}` : 'Filter'}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onBlur={onBlur}
            />
          ) : null}
          <div
            className={
              maxHeight
                ? `${maxHeight} overflow-y-auto rounded-[var(--field-radius)] border border-field-border p-3`
                : undefined
            }
          >
            {visible.length === 0 && query.trim() !== '' ? (
              <p className="text-sm text-field-help">No matches for “{query.trim()}”.</p>
            ) : (
              <GroupedChecksBase
                groups={visible}
                value={value}
                onChange={onChange}
                disabled={disabled}
                onBlur={onBlur}
              />
            )}
          </div>
        </div>
      )}
    </Field>
  );
}
