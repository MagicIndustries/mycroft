import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';
import { createSystemActor, type Actor } from '@hodor/core';
import { SESSION_MODEL_AUTO } from '@app/shared/agentSession/agentSession.constants.js';
import { agentSessionService } from '../../agentSession/agentSession.service.js';
import { authService } from '../../auth/auth.service.js';
import { bridgeService } from '../../bridge/bridge.service.js';
import { claudeCode } from '../../bridge/claudeCode.js';
import { listed } from '../../bridge/listed.js';
import { consoleService } from '../../console/console.service.js';
import { projectFolderService } from '../../projectFolder/projectFolder.service.js';
import { projectLinksService } from '../../projectLinks/projectLinks.service.js';
import { quotaService } from '../../quota/quota.service.js';
import { readStanding } from '../../risk/standing.js';
import { settingService } from '../../setting/setting.service.js';
import { mergeRelayService } from '../../threads/mergeRelay.service.js';
import { sessionName } from '../../threads/state.js';
import { addRepo, prepareWorkspace } from '../../threads/workspace.js';
import { orderPrompt } from '../order.js';
import { descendantsOf, endProcs, leavingsIn, listProcs, type Proc } from '../processes.js';
import type { Worker, WorkerRef } from '../worker.js';

// The one kind of worker there is today: a Claude Code session started in the
// background on this machine, over the bridge every other session uses. It is
// started fresh, with the order as its first and only prompt, in the folder of
// the thread its piece belongs to (shared by that thread's pieces; the session
// itself is filed under the work item's own thread), and it is ended when its
// piece is done, along with every process it started (processes.ts). It is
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
    // The place is the thread's the piece belongs to, shared by all its
    // pieces: its folder, and its worktree of the project's repo on the
    // thread's one branch. A worker is given one piece, so it is not told how
    // work is laid out in parts.
    const slug = sessionName(place.parent_id, place.parent_title, 0).replace(/^t\d+-/, '');
    const made = await prepareWorkspace(place.parent_id, slug, folder?.path ?? null, null, false);
    if ('error' in made)
      return { ok: false, error: `No place to work could be made: ${made.error}` };
    // The repo brought in is put on record for the thread the piece belongs
    // to, so its finished work there is delivered (core/deliver.service.ts).
    if (folder && made.made !== undefined)
      await mergeRelayService
        .note(place.parent_id, folder.id, join(made.cwd, basename(folder.path)), made.made)
        .catch(() => undefined);
    // A repo the order names that is not in the folder yet is brought in the
    // same way, on the thread's branch, and put on record, so the piece never
    // has to fetch one for itself and its work there is delivered.
    const brought: string[] = [];
    const missing = (order.repos ?? []).filter((name) => !existsSync(join(made.cwd, name, '.git')));
    if (missing.length > 0) {
      const known = await projectFolderService.findAll();
      for (const name of missing) {
        const hit = known.find((f) => basename(f.path) === name);
        if (!hit) continue;
        const added = await addRepo(place.parent_id, slug, hit.path);
        if ('error' in added)
          return { ok: false, error: `The repo ${name} could not be brought in: ${added.error}` };
        await mergeRelayService
          .note(place.parent_id, hit.id, added.tree, added.made)
          .catch(() => undefined);
        await projectLinksService
          .add(place.parent_id, hit.project_id, 'repo', actor)
          .catch(() => undefined);
        brought.push(...added.told.slice(0, 3));
      }
    }
    const started = await bridgeService.start(
      {
        project_id: place.project_id,
        title,
        task: order.title.slice(0, 200) || 'work',
        model: place.model ?? workerModel(),
        // With the operator's standing permission, while one is in force:
        // the risk gate applies it either way, and a worker that knows of it
        // does not stop to ask for what is already allowed.
        body: orderPrompt(
          order,
          [made.brief, ...brought].join('\n'),
          readStanding(await settingService.forUser(), new Date()),
        ),
        thread_id: place.thread_id,
        purpose: null,
      },
      actor,
      made.cwd,
      order.ask,
      // The router chooses among Claude Code's models only: a worker on
      // another runtime (the local Qwen, 2026-12-29) ended its turn twice
      // without handing anything back.
      { startedBy: 'mycroft', parent_session_id: null, runtime: 'claude_code' },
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

  async stop(ref, started) {
    const actor = await systemActor();
    const sessions = await liveOf(ref.thread_id);
    // What each session's process has under it, read before it is stopped:
    // afterwards its shells have no parent to be found by.
    let under: Proc[] = [];
    if (started && sessions.length > 0) {
      const folders = await quotaService.accountFolders();
      const agents = await claudeCode.agents([...folders.values()]);
      const procs = await listProcs();
      for (const session of sessions) {
        const pid = agents.find((a) => a.sessionId === session.externalId)?.pid;
        if (pid !== undefined) under.push(...descendantsOf(procs, pid));
      }
    }
    for (const session of sessions) {
      await consoleService.end(session.id, actor).catch(() => undefined);
      // Ended for good, never asleep: nothing starts it again.
      await agentSessionService.update(
        session.id,
        { state: 'ended', asleep: false, awaitingReply: false },
        actor,
      );
      await agentSessionService.announce(session.id);
    }
    if (!started) return;
    try {
      if (started.leavings)
        under = [...under, ...(await leavingsIn(started.leavings.folder, started.leavings.since))];
      const ended = await endProcs(under);
      if (ended.length > 0)
        console.log(
          `core: ended ${ended.length} process(es) the worker of item ${ref.item_id} left running: ${ended.map((p) => `${p.pid} ${p.command.slice(0, 80)}`).join('; ')}`,
        );
    } catch (error) {
      console.error('core could not end what a worker left running', ref.item_id, error);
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
