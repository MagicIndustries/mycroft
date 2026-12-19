import { type Actor, createSystemActor } from '@hodor/core';
import { helperPurpose } from '@app/shared/agentSession/purpose.js';
import { authService } from '../auth/auth.service.js';
import { sessionEventService } from '../sessionEvent/sessionEvent.service.js';
import { threadService } from '../thread/thread.service.js';
import { subAgentsOf } from './subAgents.js';

// A helper is an agent a session starts inside itself. Each one is a thread of
// its own under the thread its session works for, so the list of threads shows
// everything a thread set off, and selecting it shows what it did. It has no
// session: it opens when Claude Code says the helper started and closes when
// it says it stopped, or when its session ends.

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  system ??= createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

// A title has to fit one line of the thread list; a display length.
const TITLE = 80;

interface OfSession {
  id: number;
  thread_id: number | null;
  project_id: number | null;
}

export const helpersService = {
  /** Claude Code says a session started a helper: open its thread. */
  async started(session: OfSession, key: string | null, type: string | null): Promise<void> {
    if (session.thread_id === null || !key || !type) return;
    if (await threadService.findHelper(session.id, key)) return;
    // What it was asked to do is in the tool call that launched it.
    const known = subAgentsOf(await sessionEventService.findSubAgentEvents([session.id])).find(
      (a) => a.id === key,
    );
    const made = await threadService.create(
      {
        title: (known?.task ?? `${type} helper`).slice(0, TITLE),
        titledByOperator: false,
        pinOrder: null,
        project_id: session.project_id,
        standing: false,
        summary: type,
        lastActivityAt: new Date(),
        closedAt: null,
        parent_id: session.thread_id,
        // Its session waits for it.
        relation: 'blocking',
        splitFrom: null,
        splitBy: 'session',
        model: null,
        owner: 'operator',
        origin: 'agent',
        origin_session_id: session.id,
        purpose: helperPurpose(type),
        kind: 'helper',
        helperKey: key,
        stoppedAt: null,
        seenAt: null,
      },
      await systemActor(),
    );
    await threadService.announce(made.id);
  },

  /** Claude Code says a helper stopped: its thread is finished. */
  async stopped(session: { id: number }, key: string | null): Promise<void> {
    if (!key) return;
    const helper = await threadService.findHelper(session.id, key);
    if (!helper || helper.closedAt) return;
    await threadService.update(
      helper.id,
      { closedAt: new Date(), lastActivityAt: new Date() },
      await systemActor(),
    );
    await threadService.announce(helper.id);
  },

  /** A session has ended: a helper cannot outlive it. */
  async sessionEnded(sessionId: number): Promise<void> {
    for (const helper of await threadService.findOpenHelpers(sessionId)) {
      await threadService.update(helper.id, { closedAt: new Date() }, await systemActor());
      await threadService.announce(helper.id);
    }
  },
};
