import type {
  MessageRouteKind,
  MessageRouteShowIn,
  MessageRouteWake,
} from '@app/shared/messageRoute/messageRoute.constants.js';

// Where a message between threads goes, and whether it may wake an agent.
// Pure. The rules are records the operator can change (message_route); these
// are what Mycroft starts with and falls back to.
//
// Waking an agent session costs a full re-read of its conversation (thread
// 168, 2026-12-20: 170,000 tokens a call at the median), so nothing wakes one
// unless a rule says the agent has something to do. Everything else is shown
// to the operator where they are reading, and kept for the agent's next turn.

export interface RouteRule {
  kind: MessageRouteKind;
  /** A narrower sort of the kind (a notice about a split, a merge); null covers the kind. */
  topic: string | null;
  showIn: MessageRouteShowIn;
  wake: MessageRouteWake;
  reason: string;
}

export const STARTING_ROUTES: RouteRule[] = [
  {
    kind: 'progress',
    topic: null,
    showIn: 'both',
    wake: 'never',
    reason:
      'A line on where work stands is for the operator to read, in the thread and in the one it serves. No agent acts on it.',
  },
  {
    kind: 'result',
    topic: null,
    showIn: 'parent',
    wake: 'if_asked',
    reason:
      "Shown in the thread that waited on it. That thread's session is woken only if it said it would carry on with the result, or if it is itself a session's split with nobody else to carry it on; otherwise it gets the result with its next turn.",
  },
  {
    kind: 'question',
    topic: null,
    showIn: 'both',
    wake: 'never',
    reason:
      'A question is for the operator: a card with its options in the thread that asked and the one it serves. No agent reads it on the way.',
  },
  {
    kind: 'answer',
    topic: null,
    showIn: 'thread',
    wake: 'if_asked',
    reason:
      "The operator's answer goes back to the session that asked. It is woken for it only when it said it is blocked until answered; otherwise it gets the answer with its next turn.",
  },
  {
    kind: 'notice',
    topic: 'split',
    showIn: 'thread',
    wake: 'when_working',
    reason:
      'A session working right now must hear before its turn ends that part of its work has moved to another thread. An idle one hears with its next turn.',
  },
  {
    kind: 'notice',
    topic: 'merge',
    showIn: 'thread',
    wake: 'when_working',
    reason:
      "News that another thread's work landed on main: a working session hears at its turn's end, an idle one with its next turn.",
  },
  {
    kind: 'notice',
    topic: null,
    showIn: 'thread',
    wake: 'when_working',
    reason: 'Any other notice from Mycroft: no agent is woken for it.',
  },
];

/** The rule for a message: one for its topic first, then one for its kind, then Mycroft's own. */
export function ruleFor(
  rules: readonly RouteRule[],
  kind: MessageRouteKind,
  topic: string | null = null,
): RouteRule {
  const exact =
    topic === null ? undefined : rules.find((r) => r.kind === kind && r.topic === topic);
  const general = rules.find((r) => r.kind === kind && r.topic === null);
  const fallback =
    STARTING_ROUTES.find((r) => r.kind === kind && r.topic === topic) ??
    STARTING_ROUTES.find((r) => r.kind === kind && r.topic === null);
  // Every kind has a starting rule, so this only guards a kind added without one.
  return (
    exact ?? general ?? fallback ?? { kind, topic, showIn: 'thread', wake: 'never', reason: '' }
  );
}

/** How a message reaches a session. */
export type Delivery =
  /** Start a turn for it now, restarting the session if it is idle. */
  | 'wake'
  /** Hand it over when the current turn ends; kept for the next turn if none is running. */
  | 'turn_end'
  /** Kept for the next turn; nothing is started for it. */
  | 'keep';

/** What a rule means for one session: whether it is at work now, and whether it asked to be woken for this. */
export function deliveryFor(
  rule: Pick<RouteRule, 'wake'>,
  facts: { working: boolean; asked: boolean },
): Delivery {
  switch (rule.wake) {
    case 'always':
      return 'wake';
    case 'if_asked':
      return facts.asked ? 'wake' : facts.working ? 'turn_end' : 'keep';
    case 'when_working':
      return facts.working ? 'turn_end' : 'keep';
    default:
      return 'keep';
  }
}

/** Whether a message is shown in the thread it is about, and in the thread that thread serves. */
export const shownIn = (rule: Pick<RouteRule, 'showIn'>) => ({
  thread: rule.showIn !== 'parent',
  parent: rule.showIn !== 'thread',
});
