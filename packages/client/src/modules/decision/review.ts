import type { PillTone } from '../../ui/RecordView.js';

/** How each review state and kind of decision is said and coloured. */
export const REVIEW: Record<string, { label: string; tone: PillTone }> = {
  unreviewed: { label: 'Not reviewed', tone: 'warning' },
  confirmed: { label: 'Confirmed', tone: 'success' },
  wrong: { label: 'Wrong', tone: 'destructive' },
  superseded: { label: 'Superseded', tone: 'muted' },
};

export const KIND: Record<string, string> = {
  architecture: 'Architecture',
  rule: 'Rule',
  product: 'Product',
  process: 'Process',
  assumption: 'Assumption',
  conflict: 'Conflict resolution',
};
