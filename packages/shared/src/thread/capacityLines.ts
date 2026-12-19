import { type AccountQuota, quotaLine } from '../quotaReading/accountQuota.js';
import { type NodeLoadView, nodeLoadLine } from '../nodeLoad/nodeLoadView.js';

// What is known of the room there is for more work, as plain lines: the
// sessions working against the limit, each account's use of its limits, and
// each node's load. Facts only; nothing here decides whether there is room.

export interface CapacityFacts {
  working: number;
  /** How many sessions may work at once; null when nothing limits it. */
  limit: number | null;
  quotas: AccountQuota[];
  nodes: NodeLoadView[];
  /** Why a new session would not start now; null or left out when one would. */
  held?: string | null;
  /** Notes kept and lines queued that nothing has been done with. */
  backlog?: { notes: number; queued: number };
}

/** "3 notes and 2 queued lines", or null when nothing is kept. */
export function backlogLine(backlog: { notes: number; queued: number }): string | null {
  const parts = [
    backlog.notes > 0 ? `${backlog.notes} ${backlog.notes === 1 ? 'note' : 'notes'}` : null,
    backlog.queued > 0
      ? `${backlog.queued} queued ${backlog.queued === 1 ? 'line' : 'lines'}`
      : null,
  ].filter((part): part is string => part !== null);
  return parts.length === 0 ? null : parts.join(' and ');
}

/** How many more sessions may start now: a number, null when nothing limits it, 0 when one would be held. */
export function placesFree(
  facts: Pick<CapacityFacts, 'working' | 'limit' | 'held'>,
): number | null {
  if (facts.held) return 0;
  return facts.limit === null ? null : Math.max(0, facts.limit - facts.working);
}

export function capacityLines(facts: CapacityFacts, now: Date): string[] {
  const sessions =
    facts.limit === null
      ? `${facts.working} sessions working; no limit on how many may`
      : `${facts.working} of ${facts.limit} sessions working`;
  return [
    sessions,
    ...facts.quotas.flatMap((quota) => {
      const line = quotaLine(quota, now);
      return line ? [`account ${quota.name}: ${line} of its limits used`] : [];
    }),
    ...facts.nodes.map((node) => `node ${node.name}: ${nodeLoadLine(node)}`),
    ...(facts.held ? [`a new session would not start now: ${facts.held}`] : []),
    ...(facts.backlog && backlogLine(facts.backlog)
      ? [`kept and not yet acted on: ${backlogLine(facts.backlog)}`]
      : []),
  ];
}
