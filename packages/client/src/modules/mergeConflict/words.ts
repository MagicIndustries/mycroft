import type { ConflictView } from '@app/shared/mergeConflict/conflictView.js';
import type { PillTone } from '../../ui/RecordView.js';

/** How a conflict's states and outcomes are said and coloured. */
export const STATE: Record<ConflictView['state'], { label: string; tone: PillTone }> = {
  open: { label: 'Open', tone: 'warning' },
  resolved: { label: 'Resolved', tone: 'success' },
  gone: { label: 'Went away', tone: 'muted' },
  superseded: { label: 'Carried on', tone: 'muted' },
};

export const KEPT: Record<NonNullable<ConflictView['kept']>, string> = {
  both: 'kept both sides',
  ours: 'kept its own side and dropped the other',
  theirs: 'kept the other side and dropped its own',
  mixed: 'kept part of each side',
};

export const RULED_BY: Record<NonNullable<ConflictView['ruledBy']>, string> = {
  mycroft: 'Mycroft',
  operator: 'you',
};

/** What a conflict is against, after the name of its thread. */
export function againstWords(row: ConflictView): string {
  if (row.against === 'thread')
    return `and "${row.otherThread ?? 'another thread'}", neither landed`;
  return row.otherThread
    ? `against the default branch, after "${row.otherThread}" landed`
    : 'against the default branch';
}
