// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { ReactNode } from 'react';
import { formatWhen } from './RecordView.js';

// Owned forever. "Created <when> by <user> · Updated … · Deleted …" under a
// record's title. Each entry is a moment plus, when known, the actor — the
// audit spread gives one actor (the last modifier); a versioned model gives
// the rest from its history.

export interface AuditEntry {
  label: string;
  at: Date | string | null | undefined;
  userId?: number | null;
  /** Something other than a chip after "by" — a plain name, say. */
  by?: ReactNode;
}

export interface AuditStripProps {
  entries: AuditEntry[];
  /** Section 3 fills this with a UserChip. Absent = the id renders as plain text. */
  renderUser?: ((userId: number) => ReactNode) | undefined;
}

export function AuditStripBase({ entries, renderUser }: AuditStripProps) {
  const shown = entries.filter((e) => e.at);
  if (shown.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
      {shown.map((entry) => (
        <span key={entry.label} className="inline-flex items-center gap-2">
          {entry.label} <span className="text-foreground">{formatWhen(entry.at)}</span>
          {entry.userId ? (
            <>by {renderUser ? renderUser(entry.userId) : entry.userId}</>
          ) : entry.by ? (
            <>by {entry.by}</>
          ) : null}
        </span>
      ))}
    </div>
  );
}
