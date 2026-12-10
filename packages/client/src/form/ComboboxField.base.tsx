// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { Combobox } from '@base-ui-components/react/combobox';
import { cn } from '../lib/utils.js';
import { Field, fieldControlClass, type FieldChromeContract } from './Field.js';
import type { RefOption } from './RefField.js';

export interface ComboboxFieldProps extends FieldChromeContract {
  value: number | null;
  onChange: (value: number | null) => void;
  /** Relation rows, usually mapped from a list query: { id, label }. */
  options: ReadonlyArray<RefOption> | undefined;
  placeholder?: string;
}

export const comboboxPopupClass =
  'z-50 max-h-64 w-[var(--anchor-width)] overflow-auto rounded-[var(--field-radius)] ' +
  'border border-border bg-popover p-1 text-popover-foreground shadow-lg';

export const comboboxItemClass =
  'flex cursor-default items-center justify-between rounded-sm px-2 py-1.5 text-sm ' +
  'data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground';

/**
 * Typeahead single-select over relation rows (Base UI Combobox) — the
 * searchable upgrade to RefField for long lists. Same value contract
 * (id | null), so swapping one for the other is a rename.
 */
export function ComboboxFieldBase({
  label,
  hideLabel,
  className,
  classNames,
  value,
  onChange,
  options,
  placeholder = 'Search…',
  help,
  subLabel,
  required,
  disabled,
  error,
}: ComboboxFieldProps) {
  const items = (options ?? []) as RefOption[];
  const selected = items.find((option) => option.id === value) ?? null;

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
        <Combobox.Root
          items={items}
          value={selected}
          onValueChange={(item) => onChange(item?.id ?? null)}
          itemToStringLabel={(item) => item?.label ?? ''}
          disabled={disabled || options === undefined}
        >
          <span className="relative block">
            <Combobox.Input
              id={a11y.id}
              aria-invalid={a11y['aria-invalid']}
              aria-describedby={a11y['aria-describedby']}
              className={cn(fieldControlClass, 'pr-14', classNames?.control)}
              placeholder={options === undefined ? 'Loading…' : placeholder}
            />
            <span className="absolute inset-y-0 right-2 flex items-center gap-1">
              <Combobox.Clear
                className="rounded px-1 text-field-placeholder hover:text-field-fg"
                aria-label="Clear selection"
              >
                ×
              </Combobox.Clear>
              <Combobox.Trigger
                className="rounded px-0.5 text-field-placeholder hover:text-field-fg"
                aria-label="Open list"
              >
                <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4" aria-hidden="true">
                  <path
                    d="M4.5 6.5 8 10l3.5-3.5"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Combobox.Trigger>
            </span>
          </span>
          <Combobox.Portal>
            <Combobox.Positioner sideOffset={4} className="z-50">
              <Combobox.Popup className={comboboxPopupClass}>
                <Combobox.Empty className="px-2 py-1.5 text-sm text-muted-foreground">
                  No matches.
                </Combobox.Empty>
                <Combobox.List>
                  {(item: RefOption) => (
                    <Combobox.Item key={item.id} value={item} className={comboboxItemClass}>
                      {item.label}
                      <Combobox.ItemIndicator aria-hidden="true">✓</Combobox.ItemIndicator>
                    </Combobox.Item>
                  )}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      )}
    </Field>
  );
}
