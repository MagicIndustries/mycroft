// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useRef, useState } from 'react';
import { Button } from '../components/ui/button.js';

export interface FileUploadProps<Result> {
  /**
   * The actual transfer — typically the media block's typed client call:
   *   (file) => api.media.upload({ body: { file } })
   * Props-driven so this composite has no hard block dependency.
   */
  upload: (file: File) => Promise<Result>;
  onUploaded?: ((result: Result) => void) | undefined;
  accept?: string | undefined;
  label?: string;
  disabled?: boolean;
}

/** Pick a file, ship it, report back — the whole job. */
export function FileUploadBase<Result>({
  upload,
  onUploaded,
  accept,
  label = 'Upload file',
  disabled,
}: FileUploadProps<Result>) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const onPick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(false);
    try {
      const result = await upload(file);
      onUploaded?.(result);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <span className="inline-flex items-center gap-2">
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        accept={accept}
        onChange={(e) => void onPick(e.target.files?.[0])}
      />
      <Button
        type="button"
        variant="secondary"
        disabled={disabled || busy}
        onClick={() => inputRef.current?.click()}
      >
        {busy ? 'Uploading…' : label}
      </Button>
      {error ? <span className="text-sm text-destructive">Upload failed — try again.</span> : null}
    </span>
  );
}
