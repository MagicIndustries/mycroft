// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useState } from 'react';
import { Button } from '../components/ui/button.js';
import { Input } from '../components/ui/input.js';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table.js';
import { useNotification, serverMessage } from './Toasts.js';

export type EditableInput = 'text' | 'number' | 'checkbox';

export interface EditableColumn<Row> {
  key: keyof Row & string;
  header: string;
  /** Present = the cell edits inline; absent = read-only. */
  input?: EditableInput;
}

export interface EditableAdminListProps<Row extends { id: number }> {
  columns: EditableColumn<Row>[];
  rows: Row[] | undefined;
  /** Receives only the edited cells; resolve = row leaves edit mode. */
  onSave: (id: number, patch: Partial<Row>) => Promise<unknown>;
  onDelete?: ((id: number) => void) | undefined;
  isPending?: boolean;
  isError?: boolean;
  /**
   * The noun for the automatic save toasts ("Category saved"). Omit for a
   * generic "Saved".
   */
  entity?: string;
  /** Set false to suppress the automatic save toasts. Default: on. */
  toast?: boolean;
}

function cellValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toLocaleString();
  return String(value);
}

/**
 * The inline-edit grid (v1's hub-era workhorse): every row edits in place —
 * click Edit, change cells, Save. For long forms use SchemaForm in a dialog;
 * this is for the two-field touch-ups that dominate admin work.
 */
export function EditableAdminListBase<Row extends { id: number }>({
  columns,
  rows,
  onSave,
  onDelete,
  isPending,
  isError,
  entity,
  toast,
}: EditableAdminListProps<Row>) {
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState(false);

  // Inline edits don't go through useHodorForm, so this composite reports
  // its own outcome — otherwise the one list where you edit in place is the
  // one place a save says nothing. Only onSave is toasted: onDelete is
  // fire-and-forget by signature, so there's no outcome to report.
  const { addNotification } = useNotification();
  const toastEnabled = toast !== false;

  const startEdit = (row: Row) => {
    setEditing(row.id);
    setDraft({});
  };
  const save = async (id: number) => {
    setBusy(true);
    try {
      await onSave(id, draft as Partial<Row>);
      setEditing(null);
      if (toastEnabled) {
        addNotification({ message: entity ? `${entity} saved` : 'Saved', type: 'success' });
      }
    } catch (error) {
      // The row stays in edit mode (setEditing is skipped) so the user
      // doesn't lose the draft they just failed to save.
      if (toastEnabled) {
        const fallback = entity ? `Couldn't save ${entity.toLowerCase()}` : "Couldn't save";
        addNotification({ message: serverMessage(error, fallback), type: 'error' });
      }
    } finally {
      setBusy(false);
    }
  };

  const control = (column: EditableColumn<Row>, row: Row) => {
    const current = draft[column.key] ?? row[column.key];
    if (column.input === 'checkbox') {
      return (
        <input
          type="checkbox"
          className="h-4 w-4 rounded border-input"
          checked={Boolean(current)}
          onChange={(e) => setDraft({ ...draft, [column.key]: e.target.checked })}
        />
      );
    }
    return (
      <Input
        type={column.input}
        value={cellValue(current)}
        onChange={(e) =>
          setDraft({
            ...draft,
            [column.key]: column.input === 'number' ? e.target.valueAsNumber : e.target.value,
          })
        }
      />
    );
  };

  if (isError) return <p className="text-sm text-destructive">Could not load. Retry shortly.</p>;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {columns.map((column) => (
            <TableHead key={column.key}>{column.header}</TableHead>
          ))}
          <TableHead className="w-40" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {(rows ?? []).map((row) => (
          <TableRow key={row.id}>
            {columns.map((column) => (
              <TableCell key={column.key}>
                {editing === row.id && column.input
                  ? control(column, row)
                  : cellValue(row[column.key])}
              </TableCell>
            ))}
            <TableCell className="text-right">
              {editing === row.id ? (
                <span className="flex justify-end gap-1">
                  <Button size="sm" disabled={busy} onClick={() => void save(row.id)}>
                    Save
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => setEditing(null)}
                  >
                    Cancel
                  </Button>
                </span>
              ) : (
                <span className="flex justify-end gap-1">
                  <Button size="sm" variant="ghost" onClick={() => startEdit(row)}>
                    Edit
                  </Button>
                  {onDelete ? (
                    <Button size="sm" variant="ghost" onClick={() => onDelete(row.id)}>
                      Delete
                    </Button>
                  ) : null}
                </span>
              )}
            </TableCell>
          </TableRow>
        ))}
        {rows && rows.length === 0 && !isPending ? (
          <TableRow>
            <TableCell colSpan={columns.length + 1} className="text-muted-foreground">
              Nothing here yet.
            </TableCell>
          </TableRow>
        ) : null}
      </TableBody>
    </Table>
  );
}
