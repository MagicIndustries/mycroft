import { createSystemActor, defineJob } from '@hodor/core';
import { authService } from '../auth/auth.service.js';
import { agentSessionService } from './agentSession.service.js';
import { readUsage } from './transcriptUsage.js';

// A session's tokens are counted at the end of each of its turns. This goes
// over every session again, for the ones whose turn end was missed (the server
// was down, the session was ended from outside) and for sessions from before
// counts were kept.

// PLACEHOLDER, not measured: how often the recount runs. It only has to catch
// what the turn-end count missed.
const EVERY_MS = 15 * 60_000;

export const tokenUseJob = defineJob<Record<string, never>>({
  name: 'sync.token-use',
  attempts: 1,
  schedule: { every: EVERY_MS, payload: {} },
  async handler(_payload, ctx) {
    const actor = createSystemActor((await authService.seedSystem()).user_id);
    let changed = 0;
    for (const session of await agentSessionService.findCountable()) {
      const use = await readUsage(session.cwd, session.externalId).catch(() => null);
      if (!use || use.calls === session.modelCalls) continue;
      await agentSessionService.update(
        session.id,
        {
          tokensInput: use.input,
          tokensCacheWrite: use.cacheWrite,
          tokensCacheRead: use.cacheRead,
          tokensOutput: use.output,
          modelCalls: use.calls,
        },
        actor,
      );
      changed += 1;
    }
    ctx.run.note(`${changed} session(s) recounted`);
  },
});
