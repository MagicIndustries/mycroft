import { createSystemActor, defineJob } from '@hodor/core';
import { authService } from '../auth/auth.service.js';
import { plansService } from '../threads/plans.service.js';
import { bridgeService } from './bridge.service.js';

// Mail for a session is handed over when it is sent, or at the end of the
// session's turn. This goes over what is still waiting, for the cases those
// two miss: a session that was starting when the message came, and one whose
// process had gone without the server hearing of it. It also puts right the
// records of sessions whose process has gone or whose turn ended unheard, and
// puts to sleep the finished ones a restarted server no longer watches, and
// starts plan steps held for room whose release was missed (a restart).

// PLACEHOLDER, not measured: how often waiting mail is tried again. It only
// has to catch what was missed at the time.
const EVERY_MS = 2 * 60_000;

export const waitingMailJob = defineJob<Record<string, never>>({
  name: 'sync.waiting-mail',
  attempts: 1,
  schedule: { every: EVERY_MS, payload: {} },
  async handler(_payload, ctx) {
    // First the records are put right, so that mail for a session whose
    // process has gone is known to need a restart.
    const actor = createSystemActor((await authService.seedSystem()).user_id);
    const gone = await bridgeService.settleGone(actor);
    const stopped = await bridgeService.settleStopped(actor);
    await bridgeService.restIdle(actor);
    const given = await bridgeService.deliverWaiting();
    await plansService.advanceAll();
    ctx.run.note(
      `${gone} session(s) found gone; ${stopped} turn(s) ended unheard; ${given} given mail that was waiting`,
    );
  },
});
