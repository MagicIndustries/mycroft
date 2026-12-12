import { useState } from 'react';
import { Button } from '../../components/ui/button.js';
import { PasswordField } from '../../form/PasswordField.js';
import { FileUpload } from '../../ui/FileUpload.js';

// The control for a secret's value: typed or pasted into a hidden box, or
// read from a file for values that run over several lines (a private key, a
// service-account file). A file's contents are never shown.

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  error?: string | undefined;
  help?: string;
}

export function SecretValueField({ label, value, onChange, onBlur, error, help }: Props) {
  const [file, setFile] = useState<{ name: string; lines: number } | null>(null);

  // Nothing is sent anywhere here: the kit's file control is used to read the
  // file in the browser, and the text becomes the field's value.
  const read = async (chosen: File) => ({ name: chosen.name, text: await chosen.text() });
  const loaded = (result: { name: string; text: string }) => {
    onChange(result.text);
    setFile({ name: result.name, lines: result.text.split('\n').filter(Boolean).length });
  };

  return (
    <div className="space-y-2">
      {file ? (
        <p className="text-sm">
          <span className="font-medium">{label}:</span> loaded from {file.name} ({file.lines}{' '}
          {file.lines === 1 ? 'line' : 'lines'}).
        </p>
      ) : (
        <PasswordField
          label={label}
          required
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          {...(help ? { help } : {})}
          {...(error ? { error } : {})}
        />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <FileUpload
          upload={read}
          onUploaded={loaded}
          label={file ? 'Choose another file' : 'Load from a file'}
        />
        {file ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setFile(null);
              onChange('');
            }}
          >
            Type it instead
          </Button>
        ) : null}
      </div>
      {file && error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
