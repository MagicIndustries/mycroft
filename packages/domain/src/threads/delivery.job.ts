import { defineJob } from '@hodor/core';
import { deliveryGateService } from './delivery.service.js';

// PLACEHOLDER, not measured: how often branches waiting on CI are looked at
// again. Replace with something near the typical CI run time of the repos
// Mycroft delivers to; each look costs two GitHub API reads per branch.
const EVERY_MS = 2 * 60_000;

/** Move on every delivery waiting for its CI checks (threads/delivery.service.ts). */
export const deliveryWatchJob = defineJob<Record<string, never>>({
  name: 'sync.delivery-watch',
  attempts: 1,
  schedule: { every: EVERY_MS, payload: {} },
  async handler(_payload, ctx) {
    const result = await deliveryGateService.watch();
    ctx.run.note(`${result.looked} thread(s) waiting on CI looked at`);
  },
});
