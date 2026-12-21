import type { NeedsYouItem } from '@app/shared/thread/threadConsole.js';

// What can be done with one item in the needs-you list, in order: the choices
// numbered for the keyboard (Alt 1, Alt 2, ...) come first. Pure, so the list
// and the keys cannot disagree about which number does what.

export type NeedAct =
  | { do: 'decide'; decision: 'allow' | 'deny' }
  | { do: 'done' }
  | { do: 'option'; option: number }
  | { do: 'dismiss' }
  /** Typing answers it: the prompt is aimed at it. */
  | { do: 'reply' }
  /** Typing starts a thread from it. */
  | { do: 'start' };

export interface NeedChoice {
  label: string;
  act: NeedAct;
  tone: 'yes' | 'no' | 'plain' | 'type';
  /** Shown on hover: what choosing it does, when the label does not say. */
  hint?: string;
}

export const decidable = (need: NonNullable<NeedsYouItem['need']>): boolean =>
  need.approval_id !== null ||
  need.access_id !== null ||
  need.work_id !== null ||
  need.proposal_id !== null ||
  need.deploy_id !== null;

export function choicesOf(item: NeedsYouItem): NeedChoice[] {
  if (item.kind === 'notice')
    return [
      {
        label: 'Start thread',
        act: { do: 'start' },
        tone: 'type',
        hint: 'Type what you want done; it starts a thread with this notice attached.',
      },
      { label: 'Dismiss', act: { do: 'dismiss' }, tone: 'plain' },
    ];
  if (item.question)
    return [
      ...item.question.options.map((option, index) => ({
        label: option.label,
        act: { do: 'option' as const, option: index + 1 },
        tone: 'plain' as const,
        ...(option.detail ? { hint: option.detail } : {}),
      })),
      { label: 'Reply', act: { do: 'reply' }, tone: 'type', hint: 'Answer in your own words.' },
    ];
  if (item.need && decidable(item.need))
    return [
      { label: 'Allow', act: { do: 'decide', decision: 'allow' }, tone: 'yes' },
      { label: 'Deny', act: { do: 'decide', decision: 'deny' }, tone: 'no' },
    ];
  if (item.need?.parked_id != null)
    return [
      { label: 'Done with this', act: { do: 'done' }, tone: 'plain' },
      { label: 'Reply', act: { do: 'reply' }, tone: 'type' },
    ];
  return [{ label: 'Reply', act: { do: 'reply' }, tone: 'type' }];
}

/** Move the focus up or down the list, stopping at its ends. */
export function stepKey(keys: string[], at: string | null, by: 1 | -1): string | null {
  if (keys.length === 0) return null;
  const now = at === null ? -1 : keys.indexOf(at);
  if (now === -1) return keys[0] ?? null;
  return keys[Math.min(keys.length - 1, Math.max(0, now + by))] ?? null;
}
