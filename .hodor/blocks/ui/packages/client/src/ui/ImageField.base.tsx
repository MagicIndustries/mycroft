// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useState } from 'react';
import { Button } from '../components/ui/button.js';
import { Field } from '../form/Field.js';
import { MediaPicker, type PickableMedia } from './MediaPicker.js';

export interface ImageFieldProps {
  label?: string;
  help?: string;
  required?: boolean;
  error?: string | undefined;
  disabled?: boolean;
  /** The current image (controlled) — null renders the empty state. */
  value: PickableMedia | null;
  onChange: (value: PickableMedia) => void;
  /** The library to choose from — typically api.media.list() data. */
  items: PickableMedia[] | undefined;
  /** Bytes URL for previews, e.g. (id, v) => `/public/media/${id}/raw${v ? `?variant=${v}` : ''}`. */
  urlFor: (id: number, variant?: string) => string;
  /** Optional choose-or-upload: wire the media block's typed upload call. */
  upload?: ((file: File) => Promise<PickableMedia>) | undefined;
  /** Called after a successful upload (refresh `items`); the field then picks it. */
  onUploaded?: ((item: PickableMedia) => void) | undefined;
  /** Picker visibility — lets wired layers lazy-load `items` on first open. */
  onPickerOpenChange?: ((open: boolean) => void) | undefined;
  pickerTitle?: string;
}

/**
 * Single-image choose-or-upload (docs: forms): preview + Choose/Change
 * button over an integrated MediaPicker. Controlled and presentational —
 * no API calls; the caller decides what a pick means (usually a
 * media_link of one role, settled by the media block's useImageLink).
 */
export function ImageFieldBase({
  label = 'Image',
  help,
  required,
  error,
  disabled,
  value,
  onChange,
  items,
  urlFor,
  upload,
  onUploaded,
  onPickerOpenChange,
  pickerTitle = 'Choose image',
}: ImageFieldProps) {
  const [open, setOpen] = useState(false);
  const setPickerOpen = (next: boolean) => {
    setOpen(next);
    onPickerOpenChange?.(next);
  };

  return (
    <Field
      label={label}
      {...(help !== undefined ? { help } : {})}
      {...(required !== undefined ? { required } : {})}
      error={error}
    >
      {() => (
        <span className="flex items-center gap-3">
          {value ? (
            <img
              src={urlFor(value.id, value.variants.includes('thumb') ? 'thumb' : undefined)}
              alt={value.filename}
              className="h-12 w-20 rounded object-cover"
            />
          ) : (
            <span className="text-sm text-field-help">none</span>
          )}
          <Button
            type="button"
            variant="secondary"
            disabled={disabled}
            onClick={() => setPickerOpen(true)}
          >
            {value ? 'Change…' : 'Choose…'}
          </Button>
          <MediaPicker
            open={open}
            onClose={() => setPickerOpen(false)}
            title={pickerTitle}
            items={items}
            urlFor={urlFor}
            onPick={(item) => {
              onChange(item);
              setPickerOpen(false);
            }}
            upload={upload}
            onUploaded={(item) => {
              onUploaded?.(item);
              onChange(item);
              setPickerOpen(false);
            }}
          />
        </span>
      )}
    </Field>
  );
}
