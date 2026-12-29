import { createSystemActor, type Actor } from '@hodor/core';
import { SESSION_MODEL_AUTO } from '@app/shared/agentSession/agentSession.constants.js';
import { agentSessionService } from '../../agentSession/agentSession.service.js';
import { authService } from '../../auth/auth.service.js';
import { bridgeService } from '../../bridge/bridge.service.js';
import { claudeCode } from '../../bridge/claudeCode.js';
import { listed } from '../../bridge/listed.js';
import { consoleService } from '../../console/console.service.js';
import { projectFolderService } from '../../projectFolder/projectFolder.service.js';
import { quotaService } from '../../quota/quota.service.js';
import { sessionName } from '../../threads/state.js';
import { prepareWorkspace } from '../../threads/workspace.js';
import { orderPrompt } from '../order.js';
import type { Worker, WorkerRef } from '../worker.js';

// The one kind of worker there is today: a Claude Code session started in the
// background on this machine, over the bridge every other session uses. It is
// started fresh, with the order as its first and only prompt, in the folder of
// the work item's own thread, and it is ended when its piece is done. It is
// never put to sleep, woken, forked, resumed or replaced: the bridge leaves a
// session whose thread is a work item's alone (bridge.service's forWorkItem).

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  if (!system) system = createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

// PLACEHOLDERS, not measured. A started session makes itself known over its
// own hooks a moment after it is launched: START_WAIT_MS is how long that is
// waited for before the start is taken to have worked without a record yet,
// and START_POLL_MS how often the record is looked for. START_GRACE_MS is how
// long after a start a worker with no record, or no process listed yet, still
// counts as there. Replace them from the gap seen between a launch and the
// session's first hook.
const START_WAIT_MS = 20_000;
const START_POLL_MS = 500;
const START_GRACE_MS = 90_000;

/** The model a worker runs on when its thread names none: MYCROFT_WORKER_MODEL, else the router's choice. */
const workerModel = () => process.env['MYCROFT_WORKER_MODEL'] || SESSION_MODEL_AUTO;

const liveOf = async (threadId: number) =>
  (await agentSessionService.findForThreads([threadId])).filter((s) => s.state !== 'ended');

const young = (ref: WorkerRef) =>
  ref.startedAt !== null && Date.now() - ref.startedAt.getTime() < START_GRACE_MS;

export const claudeCodeWorker: Worker = {
  kind: 'claude_code',

  async start(order, place) {
    const actor = await systemActor();
    const [folder] =
      place.project_id === null ? [] : await projectFolderService.findForProject(place.project_id);
    const title = sessionName(place.thread_id, order.title, place.earlier);
    // The thread the piece belongs to is named as the one that waits on it,
    // which is what leaves out the advice to split the work into parts.
    const made = await prepareWorkspace(
      place.thread_id,
      title.replace(/^t\d+-/, ''),
      folder?.path ?? null,
      place.parent_id,
    );
    if ('error' in made)
      return { ok: false, error: `No place to work could be made: ${made.error}` };
    const started = await bridgeService.start(
      {
        project_id: place.project_id,
        title,
        task: order.title.slice(0, 200) || 'work',
        model: place.model ?? workerModel(),
        body: orderPrompt(order, made.brief),
        thread_id: place.thread_id,
        purpose: null,
      },
      actor,
      made.cwd,
      order.ask,
      { startedBy: 'mycroft', parent_session_id: null },
    );
    if (!started) return { ok: false, error: 'Its project no longer exists.' };
    if ('error' in started) return { ok: false, error: started.error };
    // Its record, once it has made itself known.
    for (const until = Date.now() + START_WAIT_MS; Date.now() < until; ) {
      const session = await agentSessionService.findOne({ title });
      if (session) return { ok: true, session_id: session.id };
      await new Promise((r) => setTimeout(r, START_POLL_MS));
    }
    return { ok: true, session_id: null };
  },

  async note(ref, text) {
    const session = (await liveOf(ref.thread_id)).at(-1);
    if (!session) return false;
    // Handed over after its next tool call, in the middle of its turn. Never
    // by starting it again: the bridge does not restart a worker.
    const sent = await bridgeService
      .sendFromMycroft(session.id, text, await systemActor())
      .catch(() => null);
    return sent?.how === 'working' || sent?.how === 'held' || sent?.how === 'starting';
  },

  async stop(ref) {
    const actor = await systemActor();
    for (const session of await liveOf(ref.thread_id)) {
      await consoleService.end(session.id, actor).catch(() => undefined);
      // Ended for good, never asleep: nothing starts it again.
      await agentSessionService.update(
        session.id,
        { state: 'ended', asleep: false, awaitingReply: false },
        actor,
      );
      await agentSessionService.announce(session.id);
    }
  },

  async alive(ref) {
    const sessions = await liveOf(ref.thread_id);
    if (sessions.length === 0) return young(ref);
    const folders = await quotaService.accountFolders();
    const agents = await claudeCode.agents([...folders.values()]);
    // A listing with nothing in it is also what a failed listing looks like.
    if (agents.length === 0) return true;
    return (
      sessions.some((s) => listed(agents.find((a) => a.sessionId === s.externalId)) !== 'gone') ||
      young(ref)
    );
  },
};
