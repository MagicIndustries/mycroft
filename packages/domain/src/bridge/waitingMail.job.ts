import { defineJob } from '@hodor/core';
import { bridgeService } from './bridge.service.js';

// Mail for a session is handed over when it is sent, or at the end of the
// session's turn. This goes over what is still waiting, for the cases those
// two miss: a session that was starting when the message came, and one whose
// process had gone without the server hearing of it.

// PLACEHOLDER, not measured: how often waiting mail is tried again. It only
// has to catch what was missed at the time.
const EVERY_MS = 2 * 60_000;

export const waitingMailJob = defineJob<Record<string, never>>({
  name: 'sync.waiting-mail',
  attempts: 1,
  schedule: { every: EVERY_MS, payload: {} },
  async handler(_payload, ctx) {
    ctx.run.note(`${await bridgeService.deliverWaiting()} session(s) given mail that was waiting`);
  },
});
