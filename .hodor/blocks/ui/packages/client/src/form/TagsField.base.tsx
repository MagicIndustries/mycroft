// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { Combobox } from '@base-ui-components/react/combobox';
import { comboboxItemClass, comboboxPopupClass } from './ComboboxField.js';
import { cn } from '../lib/utils.js';
import { Field, type FieldChromeContract } from './Field.js';
import type { RefOption } from './RefField.js';

export interface TagsFieldProps extends FieldChromeContract {
  /** Selected ids (many-to-many relations, tag sets). */
  value: number[];
  onChange: (value: number[]) => void;
  options: ReadonlyArray<RefOption> | undefined;
  placeholder?: string;
}

/**
 * Multi-select with chips (Base UI Combobox, multiple): type to filter,
 * pick many, remove from the chip row. Value contract is `number[]` of
 * option ids.
 */
export function TagsFieldBase({
  label,
  hideLabel,
  className,
  classNames,
  value,
  onChange,
  options,
  placeholder = 'Add…',
  help,
  subLabel,
  required,
  disabled,
  error,
}: TagsFieldProps) {
  const items = (options ?? []) as RefOption[];
  const selected = items.filter((option) => value.includes(option.id));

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
          multiple
          items={items}
          value={selected}
          onValueChange={(next) => onChange(next.map((option) => option.id))}
          itemToStringLabel={(item) => item?.label ?? ''}
          disabled={disabled || options === undefined}
        >
          <Combobox.Chips
            className={cn(
              'flex min-h-9 w-full flex-wrap items-center gap-1.5 rounded-[var(--field-radius)] border border-field-border bg-field-bg px-2 py-1.5 shadow-sm focus-within:border-field-ring focus-within:ring-2 focus-within:ring-field-ring/40',
              classNames?.control,
            )}
          >
            {selected.map((option) => (
              <Combobox.Chip
                key={option.id}
                className="flex items-center gap-1 rounded-md bg-accent px-2 py-0.5 text-xs text-accent-foreground"
              >
                {option.label}
                <Combobox.ChipRemove
                  className="text-accent-foreground/60 hover:text-accent-foreground"
                  aria-label={`Remove ${option.label}`}
                >
                  ×
                </Combobox.ChipRemove>
              </Combobox.Chip>
            ))}
            <Combobox.Input
              id={a11y.id}
              aria-invalid={a11y['aria-invalid']}
              aria-describedby={a11y['aria-describedby']}
              className="min-w-24 flex-1 bg-transparent text-sm text-field-fg outline-none placeholder:text-field-placeholder"
              placeholder={options === undefined ? 'Loading…' : placeholder}
            />
          </Combobox.Chips>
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
