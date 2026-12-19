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
  ];
}
