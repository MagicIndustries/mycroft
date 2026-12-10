// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
//
// A record's history (hodor .scratch/record-view/06): what a `--versioned`
// model's History tab shows. Presentational — it takes the versions the
// `<model>Version` endpoint returns (newest first, each a FULL snapshot) and
// works out what changed by comparing each one with the version before it.
// Nothing is stored as a diff, so a column added or dropped later never makes
// an old version unreadable.
//
// Read-only on purpose: there is no revert. Restoring an old version is an
// ordinary edit, made by a person, recorded as the next version.
import type { ReactNode } from 'react';
import { History } from 'lucide-react';
import { Button } from '../components/ui/button.js';
import { cn } from '../lib/utils.js';
import { Pill, formatWhen, type PillTone } from './RecordView.js';

export type VersionEvent = 'created' | 'updated' | 'deleted' | 'restored';

/** One version as the `<model>Version` list returns it. */
export interface VersionLike {
  id: number;
  version: number;
  event: VersionEvent;
  snapshot: Record<string, unknown>;
  createdAt: Date | string;
  createdBy: number;
}

export interface FieldChange {
  field: string;
  before: unknown;
  after: unknown;
}

/**
 * Columns every write touches, so a diff that listed them would say
 * "something changed" on every line and nothing useful on any of them. The
 * event (deleted / restored) already says what `deletedAt` would.
 */
export const NOISE_FIELDS: readonly string[] = [
  'id',
  'createdAt',
  'updatedAt',
  'createdBy',
  'updatedBy',
  'auditUser_id',
  'deletedAt',
];

/** What differs between two snapshots, by JSON value, ignoring `ignore`. */
export function diffSnapshots(
  before: Record<string, unknown> | undefined,
  after: Record<string, unknown>,
  ignore: readonly string[] = NOISE_FIELDS,
): FieldChange[] {
  if (!before) return [];
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  return keys
    .filter((key) => !ignore.includes(key))
    .filter((key) => JSON.stringify(before[key] ?? null) !== JSON.stringify(after[key] ?? null))
    .map((field) => ({ field, before: before[field] ?? null, after: after[field] ?? null }));
}

const EVENT: Record<VersionEvent, { label: string; tone: PillTone }> = {
  created: { label: 'Created', tone: 'success' },
  updated: { label: 'Updated', tone: 'primary' },
  deleted: { label: 'Deleted', tone: 'destructive' },
  restored: { label: 'Restored', tone: 'warning' },
};

function short(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text.length > 40 ? `${text.slice(0, 39)}…` : text;
}

// Generic over the version type, so `onView` hands back the caller's own
// (e.g. a generated `PostVersion`, whose dates are already Dates).
export interface VersionHistoryProps<V extends VersionLike = VersionLike> {
  /** Newest first, as the endpoint returns them. */
  versions: V[];
  /** A field's label; the raw name when absent. */
  fieldLabel?: (field: string) => string;
  /** Who made a version — identity's UserChipById in a generated view. */
  renderUser?: (userId: number) => ReactNode;
  /** Fields left out of the change chips. */
  ignore?: readonly string[];
  /** The version currently on screen, if an older one is being looked at. */
  viewing?: number | null;
  onView?: (version: V) => void;
  className?: string;
}

export function VersionHistoryBase<V extends VersionLike>({
  versions,
  fieldLabel = (field) => field,
  renderUser = (userId) => `User #${userId}`,
  ignore = NOISE_FIELDS,
  viewing = null,
  onView,
  className,
}: VersionHistoryProps<V>) {
  if (versions.length === 0) {
    return (
      <p className={cn('text-sm text-muted-foreground', className)}>
        No history yet — versions are kept from the first change after the model became versioned.
      </p>
    );
  }
  const latest = versions[0]?.version;
  return (
    <ol className={cn('divide-y divide-border', className)} aria-label="Version history">
      {versions.map((entry, index) => {
        // Newest first, so the version before this one is the NEXT entry.
        const changes =
          entry.event === 'updated'
            ? diffSnapshots(versions[index + 1]?.snapshot, entry.snapshot, ignore)
            : [];
        const event = EVENT[entry.event];
        const isLatest = entry.version === latest;
        return (
          <li
            key={entry.id}
            className={cn(
              'flex items-start gap-3 py-3',
              viewing === entry.version && 'bg-accent/40',
            )}
          >
            <span className="w-10 shrink-0 pt-0.5 font-mono text-sm text-muted-foreground">
              v{entry.version}
            </span>
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Pill tone={event.tone}>{event.label}</Pill>
                {isLatest ? <Pill tone="muted">Current</Pill> : null}
                <span className="text-muted-foreground">{formatWhen(entry.createdAt)}</span>
                <span className="text-muted-foreground">by</span>
                {renderUser(entry.createdBy)}
              </div>
              {changes.length > 0 ? (
                <ul
                  className="flex flex-wrap gap-1.5"
                  aria-label={`Changes in version ${entry.version}`}
                >
                  {changes.map((change) => (
                    <li
                      key={change.field}
                      className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                    >
                      <span className="font-medium text-foreground">
                        {fieldLabel(change.field)}
                      </span>
                      : {short(change.before)} → {short(change.after)}
                    </li>
                  ))}
                </ul>
              ) : entry.event === 'updated' ? (
                <p className="text-xs text-muted-foreground">
                  {/* The oldest kept version has nothing before it to compare
                      with: a model versioned after it was created starts its
                      history at its first change, not at its creation. */}
                  {index === versions.length - 1
                    ? 'History starts here — nothing earlier was kept.'
                    : 'No visible field changed.'}
                </p>
              ) : null}
            </div>
            {onView && !isLatest ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onView(entry)}
                aria-label={`View version ${entry.version}`}
              >
                View
              </Button>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

export interface VersionBannerProps {
  version: VersionLike;
  /** Back to the record as it is now. */
  onBack: () => void;
  renderUser?: (userId: number) => ReactNode;
}

/** Goes in RecordView's `banner` while an older version is on screen. */
export function VersionBannerBase({
  version,
  onBack,
  renderUser = (userId) => `User #${userId}`,
}: VersionBannerProps) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-3 rounded-md border border-warning/40 bg-warning/10 px-4 py-2 text-sm"
    >
      <History className="size-4 shrink-0" aria-hidden />
      <span>
        Viewing version {version.version} — {EVENT[version.event].label.toLowerCase()}{' '}
        {formatWhen(version.createdAt)} by {renderUser(version.createdBy)}. Read-only.
      </span>
      <Button variant="outline" size="sm" className="ml-auto" onClick={onBack}>
        Back to current
      </Button>
    </div>
  );
}
