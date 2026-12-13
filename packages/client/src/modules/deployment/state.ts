import type { PillTone } from '../../ui/RecordView.js';

/** How each state of a deployment is said and coloured. */
export const DEPLOY_STATE: Record<string, { label: string; tone: PillTone }> = {
  held: { label: 'Waiting for you', tone: 'warning' },
  queued: { label: 'Starting', tone: 'primary' },
  running: { label: 'Running', tone: 'primary' },
  done: { label: 'Done', tone: 'success' },
  failed: { label: 'Failed', tone: 'destructive' },
  declined: { label: 'Declined', tone: 'muted' },
};
