import type { WorkLimitKind } from '@app/shared/workLimit/workLimit.constants.js';

// What Mycroft recommends for a machine's limits, worked out from the machine
// itself: how many cores it has and how much memory. This is the assessment a
// node gets when it is set up; the figures are starting points for the
// operator to change, and each says what it rests on. Pure.

/**
 * Whether a person also works on the machine. `shared`: yes (ursa, the
 * operator's own machine), so limits keep room for them. `dedicated`: nobody
 * sits at it, so it can be used fully and is held back only by what keeps the
 * machine itself healthy.
 */
export type NodeUse = 'shared' | 'dedicated';

export interface NodeFacts {
  name: string;
  cores: number;
  memoryTotalMb: number;
  /** Left out, the machine is taken to be shared: the careful reading. */
  use?: NodeUse;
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
// - A dedicated machine gets no load ceiling: nobody's own work is being
//   protected, and a busy machine only makes its own sessions slower. It keeps
//   the least memory free, so that it does not swap.
const LOAD_PERCENT = 85;
const MEMORY_SHARE = 0.1;
const MEMORY_LEAST_GB = 4;

export function recommendNodeLimits(node: NodeFacts): LimitRecommendation[] {
  const totalGb = Math.round(node.memoryTotalMb / 1024);
  if (node.use === 'dedicated')
    return [
      {
        name: `Memory ${node.name} keeps free`,
        kind: 'node_memory_free_gb',
        amount: MEMORY_LEAST_GB,
        reason: `A starting figure, recommended from the machine: ${node.name} is a dedicated node with ${totalGb} GB, so nothing is held back for a person. ${MEMORY_LEAST_GB} GB is kept free so that a new session does not push it into swapping. No limit on its load is recommended. What one session needs has not been measured; replace this when it has.`,
      },
    ];
  const freeGb = Math.max(MEMORY_LEAST_GB, Math.round(totalGb * MEMORY_SHARE));
  return [
    {
      name: `Load on ${node.name} before new sessions wait`,
      kind: 'node_load_percent',
      amount: LOAD_PERCENT,
      reason: `A starting figure, recommended from the machine: ${node.name} is shared with your own work and has ${node.cores} cores; at 100% every one is spoken for. ${LOAD_PERCENT}% leaves a new session something to run on and keeps Mycroft from adding work to a machine already busy with yours. Replace it from the load readings once there are weeks of them.`,
    },
    {
      name: `Memory ${node.name} keeps free`,
      kind: 'node_memory_free_gb',
      amount: freeGb,
      reason: `A starting figure, recommended from the machine: ${node.name} is shared with your own work and has ${totalGb} GB; this is a tenth of it (never less than ${MEMORY_LEAST_GB} GB), kept free so a new session does not push it into swapping. What one session needs has not been measured; replace this when it has.`,
    },
  ];
}
