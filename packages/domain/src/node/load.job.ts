import { createSystemActor, defineJob } from '@hodor/core';
import { authService } from '../auth/auth.service.js';
import { loadService } from './load.service.js';

// PLACEHOLDER, not measured: how often a node's load is read. Often enough to
// see a busy spell, seldom enough that a day is a few hundred rows a node.
// Nothing removes old readings yet: how long they are worth keeping is not
// decided, and waits on what choosing a node turns out to need.
const EVERY_MS = 5 * 60_000;

export const nodeLoadJob = defineJob<Record<string, never>>({
  name: 'sync.node-load',
  attempts: 1,
  schedule: { every: EVERY_MS, payload: {} },
  async handler(_payload, ctx) {
    const actor = createSystemActor((await authService.seedSystem()).user_id);
    const read = await loadService.read(actor);
    ctx.run.note(`load ${read.loadPercent}% of ${read.cores} cores`);
  },
});
