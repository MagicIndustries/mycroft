import { useState } from 'react';
import { Combobox } from '@base-ui-components/react/combobox';
import { cn } from '../lib/utils.js';
import { comboboxItemClass, comboboxPopupClass } from '../form/ComboboxField.base.js';
import { Field, fieldControlClass, type FieldChromeContract } from '../form/Field.js';
import type { RefOption } from '../form/RefField.js';

// Pick one of a set of records, or add one by typing a name that is not there.
// The same value contract as RefField and ComboboxField (id | null). Adding is
// the caller's business: it is handed the typed name and answers by changing
// the value once the record exists.
//
// A candidate for the Hodor field kit rather than a permanent home here.

export interface RecordPickerFieldProps extends FieldChromeContract {
  value: number | null;
  onChange: (value: number | null) => void;
  options: ReadonlyArray<RefOption> | undefined;
  /** What one of these is called, for the "Add" row: "organisation". */
  noun: string;
  /** Called with the typed name when the person chooses to add it. Omit to allow picking only. */
  onAdd?: (name: string) => void;
  placeholder?: string;
}

const ADD = -1;

export function RecordPickerField({
  label,
  hideLabel,
  className,
  classNames,
  value,
  onChange,
  options,
  noun,
  onAdd,
  placeholder,
  help,
  subLabel,
  required,
  disabled,
  error,
}: RecordPickerFieldProps) {
  const [typed, setTyped] = useState('');
  const records = (options ?? []) as RefOption[];
  const selected = records.find((option) => option.id === value) ?? null;
  const name = typed.trim();
  const offerAdd =
    onAdd !== undefined &&
    name !== '' &&
    !records.some((option) => option.label.toLowerCase() === name.toLowerCase());
  const items = offerAdd ? [...records, { id: ADD, label: `Add ${noun} “${name}”` }] : records;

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
          onInputValueChange={(text) => setTyped(text)}
          onValueChange={(item) => {
            if (item?.id === ADD) onAdd?.(name);
            else onChange(item?.id ?? null);
          }}
          itemToStringLabel={(item) => (item?.id === ADD ? name : (item?.label ?? ''))}
          disabled={disabled || options === undefined}
        >
          <span className="relative block">
            <Combobox.Input
              id={a11y.id}
              aria-invalid={a11y['aria-invalid']}
              aria-describedby={a11y['aria-describedby']}
              className={cn(fieldControlClass, 'pr-14', classNames?.control)}
              placeholder={
                options === undefined
                  ? 'Loading…'
                  : (placeholder ?? (onAdd ? 'Pick one, or type a new name' : 'Pick one'))
              }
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
                    <Combobox.Item
                      key={item.id}
                      value={item}
                      className={cn(comboboxItemClass, item.id === ADD && 'font-medium')}
                    >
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
