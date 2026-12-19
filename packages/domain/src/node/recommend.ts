import type { WorkLimitKind } from '@app/shared/workLimit/workLimit.constants.js';

// What Mycroft recommends for a machine's limits, worked out from the machine
// itself: how many cores it has and how much memory. This is the assessment a
// node gets when it is set up; the figures are starting points for the
// operator to change, and each says what it rests on. Pure.

export interface NodeFacts {
  name: string;
  cores: number;
  memoryTotalMb: number;
}

export interface LimitRecommendation {
  name: string;
  kind: WorkLimitKind;
  amount: number;
  reason: string;
}

// STARTING FIGURES, NOT MEASURED AS LIMITS. What they rest on:
// - Load: at 100 every core is spoken for. On ursa (18 cores) the first day of
//   readings ran from 4 to 58 with sessions and test runs going, so 85 has not
//   been reached by Mycroft's own work; it is there to stop new work piling
//   onto a machine something else is already using hard.
// - Memory: a tenth of what the machine has, and never less than 4 GB, kept
//   free so that a new session does not push the machine into swapping. What
//   one session's process needs has not been measured.
const LOAD_PERCENT = 85;
const MEMORY_SHARE = 0.1;
const MEMORY_LEAST_GB = 4;

export function recommendNodeLimits(node: NodeFacts): LimitRecommendation[] {
  const totalGb = Math.round(node.memoryTotalMb / 1024);
  const freeGb = Math.max(MEMORY_LEAST_GB, Math.round(totalGb * MEMORY_SHARE));
  return [
    {
      name: `Load on ${node.name} before new sessions wait`,
      kind: 'node_load_percent',
      amount: LOAD_PERCENT,
      reason: `A starting figure, recommended from the machine: ${node.name} has ${node.cores} cores, and at 100% every one is spoken for. ${LOAD_PERCENT}% leaves a new session something to run on and keeps Mycroft from adding work to a machine already busy with yours. Replace it from the load readings once there are weeks of them.`,
    },
    {
      name: `Memory ${node.name} keeps free`,
      kind: 'node_memory_free_gb',
      amount: freeGb,
      reason: `A starting figure, recommended from the machine: ${node.name} has ${totalGb} GB, and this is a tenth of it (never less than ${MEMORY_LEAST_GB} GB), kept free so a new session does not push it into swapping. What one session needs has not been measured; replace this when it has.`,
    },
  ];
}
