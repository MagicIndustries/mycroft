// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { Button } from '../components/ui/button.js';
import { DialogFrame } from './Dialog.js';
import { FileUpload } from './FileUpload.js';

/** The slice of a media row the picker renders — matches MediaSchema. */
export interface PickableMedia {
  id: number;
  filename: string;
  kind: string;
  variants: string[];
}

export interface MediaPickerProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  /** The library to choose from — typically api.media.list() data. */
  items: PickableMedia[] | undefined;
  /** Bytes URL for previews, e.g. (id, v) => `/admin/media/${id}/raw${v ? `?variant=${v}` : ''}`. */
  urlFor: (id: number, variant?: string) => string;
  onPick: (item: PickableMedia) => void;
  /** Optional choose-or-upload: wire the media block's typed upload call. */
  upload?: ((file: File) => Promise<PickableMedia>) | undefined;
  /** Called after a successful upload — refresh `items`, then usually onPick it. */
  onUploaded?: ((item: PickableMedia) => void) | undefined;
}

/**
 * Choose-or-upload (role-agnostic: the caller decides what the pick means —
 * usually an attach with a specific link role). Images preview via their
 * thumb variant; everything else shows kind + filename.
 */
export function MediaPickerBase({
  open,
  onClose,
  title = 'Choose media',
  items,
  urlFor,
  onPick,
  upload,
  onUploaded,
}: MediaPickerProps) {
  return (
    <DialogFrame open={open} onClose={onClose} title={title}>
      {upload ? (
        <div className="mb-4">
          <FileUpload upload={upload} {...(onUploaded ? { onUploaded } : {})} />
        </div>
      ) : null}
      <div className="grid max-h-80 grid-cols-3 gap-2 overflow-y-auto">
        {(items ?? []).map((item) => (
          <button
            key={item.id}
            type="button"
            className="flex flex-col items-center gap-1 rounded-md border border-border p-2 text-left hover:bg-secondary"
            onClick={() => onPick(item)}
          >
            {item.kind === 'image' ? (
              <img
                src={urlFor(item.id, item.variants.includes('thumb') ? 'thumb' : undefined)}
                alt={item.filename}
                className="h-16 w-full rounded object-cover"
              />
            ) : (
              <span className="flex h-16 w-full items-center justify-center rounded bg-secondary text-xs uppercase text-muted-foreground">
                {item.kind}
              </span>
            )}
            <span className="w-full truncate text-xs">{item.filename}</span>
          </button>
        ))}
        {items && items.length === 0 ? (
          <p className="col-span-3 text-sm text-muted-foreground">No media yet.</p>
        ) : null}
      </div>
      <div className="mt-4 flex justify-end">
        <Button variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>
    </DialogFrame>
  );
}
