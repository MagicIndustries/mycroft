import { defineJob } from '@hodor/core';
import { coreRecoverService, recoveredText } from './recover.service.js';

// The stalled check for threads Mycroft's core speaks for: every minute, the
// record is read and whatever it shows was left standing is set going again
// (recover.service.ts says what). A worker's ending, a result and a typed
// line are usually dealt with at once, as they arrive. This is for the ones
// that were not: a process killed outright, a server that was down or was
// restarted with turns still queued.

// PLACEHOLDER, not measured: how often the check runs. It only has to catch
// what was missed at the time; replace it from how long a dead worker is
// tolerable to the operator against what a listing of sessions costs.
const EVERY_MS = 60_000;

export const coreStalledJob = defineJob<Record<string, never>>({
  name: 'sync.core-stalled',
  attempts: 1,
  schedule: { every: EVERY_MS, payload: {} },
  async handler(_payload, ctx) {
    ctx.run.note(recoveredText(await coreRecoverService.check()));
  },
});
