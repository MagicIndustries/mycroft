import type { DecisionScope } from '@app/shared/decision/decision.constants.js';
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
  preference: 'Preference',
  instruction: 'Standing instruction',
  product: 'Product',
  process: 'Process',
  assumption: 'Assumption',
  conflict: 'Conflict resolution',
};

/** How far a decision applies, as it is said, and the next step wider. */
export const SCOPE: Record<DecisionScope, string> = {
  thread: 'this thread only',
  project: 'its project',
  area: 'its whole area',
  always: 'everything',
};
export const WIDER: Record<DecisionScope, DecisionScope | null> = {
  thread: 'project',
  project: 'area',
  area: 'always',
  always: null,
};
