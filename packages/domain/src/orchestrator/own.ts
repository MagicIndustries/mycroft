import { createSystemActor, type Actor } from '@hodor/core';
import type { OrchestratorActionKind } from '@app/shared/orchestratorAction/orchestratorAction.constants.js';
import { authService } from '../auth/auth.service.js';
import { orchestratorActionService } from '../orchestratorAction/orchestratorAction.service.js';
import { forThread } from '../ownCall/context.js';
import { threadService } from '../thread/thread.service.js';

// Mycroft's own work, kept the way the operator's is: as threads. Each kind of
// thing Mycroft does by itself belongs to one of its own standing threads, and
// every single thing it does is an action recorded on that thread, with the
// operator's thread it was done for when there was one. Nothing Mycroft does in
// the background should happen without a line here: looking at what is typed,
// naming a thread, starting or restarting a session, carrying a message,
// arranging a workspace, choosing a model, and, as they are built, work with
// nodes, outside services, databases and the knowledge base. A new kind of
// work adds a kind and says which thread it belongs to; if it fits none, it
// gets a thread of its own.

export const OWN_THREADS = {
  watching: 'Watching what is typed',
  sessions: 'Running sessions and carrying messages',
  arranging: 'Arranging threads and workspaces',
  models: 'Choosing models',
  checking: 'Checking risky actions',
  delivering: 'Delivering finished work',
  other: 'Other work',
} as const;
type OwnThread = keyof typeof OWN_THREADS;

const THREAD_OF: Record<OrchestratorActionKind, OwnThread> = {
  check_draft: 'watching',
  title_thread: 'watching',
  answer_line: 'watching',
  start_session: 'sessions',
  close_session: 'sessions',
  replace_session: 'sessions',
  deliver_message: 'sessions',
  tell_thread: 'sessions',
  split_thread: 'arranging',
  plan: 'arranging',
  project_areas: 'arranging',
  close_thread: 'arranging',
  hold_work: 'arranging',
  answer_question: 'sessions',
  settled_question: 'sessions',
  bring_repo: 'arranging',
  relay_merge: 'arranging',
  update_checkout: 'arranging',
  conflict: 'arranging',
  risk_check: 'checking',
  delivery: 'delivering',
  route_model: 'models',
  other: 'other',
};

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  if (!system) system = createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

// Each own thread's id once found or made; one lookup at a time, so two
// actions arriving together cannot make the same thread twice.
const ids = new Map<OwnThread, Promise<number>>();
function ownThreadId(which: OwnThread): Promise<number> {
  let id = ids.get(which);
  if (!id) {
    id = (async () => {
      const title = OWN_THREADS[which];
      const found = await threadService.findOwn(title);
      if (found) return found.id;
      const made = await threadService.create(
        {
          title,
          titledByOperator: false,
          pinOrder: null,
          project_id: null,
          standing: true,
          summary: null,
          lastActivityAt: new Date(),
          closedAt: null,
          parent_id: null,
          relation: null,
          splitFrom: null,
          splitBy: null,
          owner: 'mycroft',
          model: null,
          origin: 'mycroft',
          origin_session_id: null,
          purpose: null,
          kind: 'work',
          helperKey: null,
          attention: null,
          stoppedAt: null,
          seenAt: null,
          resultWakes: false,
          core: false,
        },
        await systemActor(),
      );
      return made.id;
    })();
    ids.set(which, id);
    id.catch(() => ids.delete(which));
  }
  return id;
}

export interface OwnAction {
  kind: OrchestratorActionKind;
  /** What was done, in a line the operator can read. */
  summary: string;
  /** The operator's thread it was done for. */
  thread_id?: number | null;
  session_id?: number | null;
  detail?: Record<string, unknown>;
  durationMs?: number;
  failed?: boolean;
}

/** Record one thing Mycroft did. Never throws: failing to record must not stop the work. */
export async function noteOwn(action: OwnAction): Promise<void> {
  try {
    const actor = await systemActor();
    const ownThread_id = await ownThreadId(THREAD_OF[action.kind]);
    await orchestratorActionService.create(
      {
        kind: action.kind,
        ownThread_id,
        thread_id: action.thread_id ?? null,
        session_id: action.session_id ?? null,
        summary: action.summary.slice(0, 2000),
        detail: action.detail ?? null,
        durationMs: action.durationMs ?? null,
        failed: action.failed ?? false,
      },
      actor,
    );
    await threadService.update(ownThread_id, { lastActivityAt: new Date() }, actor);
    await threadService.announce(ownThread_id);
  } catch {
    // The work it describes has already happened; there is nowhere to say so.
  }
}

/**
 * Do a piece of Mycroft's own work and record it with how long it took. `told`
 * turns the result into the line that is kept; work that throws is recorded as
 * failed with the error, and the error is thrown on.
 */
export async function own<T>(
  action: Omit<OwnAction, 'summary' | 'durationMs' | 'failed'> & { doing: string },
  work: () => Promise<T>,
  told: (result: T) => { summary: string; failed?: boolean; detail?: Record<string, unknown> },
): Promise<T> {
  const began = Date.now();
  const { doing, ...rest } = action;
  try {
    // What the work calls can tell which thread it is for (see ownCall/context.ts).
    const result = await forThread(rest.thread_id ?? null, work);
    const said = told(result);
    void noteOwn({
      ...rest,
      summary: said.summary,
      failed: said.failed ?? false,
      detail: { ...rest.detail, ...said.detail },
      durationMs: Date.now() - began,
    });
    return result;
  } catch (error) {
    void noteOwn({
      ...rest,
      summary: `${doing}: ${error instanceof Error ? error.message : String(error)}`,
      failed: true,
      durationMs: Date.now() - began,
    });
    throw error;
  }
}
