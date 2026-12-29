import { createSystemActor, type Actor } from '@hodor/core';
import type { CoreTurnTrigger } from '@app/shared/coreTurn/coreTurn.constants.js';
import type { Thread as ThreadRow } from '@app/shared/thread/thread.schemas.js';
import type { ThreadEntry as ThreadEntryRow } from '@app/shared/threadEntry/threadEntry.schemas.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { briefAmendmentService } from '../briefAmendment/briefAmendment.service.js';
import { coreTurnService } from '../coreTurn/coreTurn.service.js';
import { operatorQuestionService } from '../operatorQuestion/operatorQuestion.service.js';
import { forThread } from '../ownCall/context.js';
import { threadService } from '../thread/thread.service.js';
import { threadBriefService } from '../threadBrief/threadBrief.service.js';
import { threadEntryService } from '../threadEntry/threadEntry.service.js';
import { isHalted, resume, stoppedText, stopTree } from '../threads/halt.js';
import { onCoreLine } from '../threads/threads.service.js';
import { workItemService } from '../workItem/workItem.service.js';
import { type CoreRecord, RECENT_TURNS } from './context.js';
import { claudeCoreModel, type CoreDecision, type CoreModel } from './model.js';
import {
  haltText,
  readShortcut,
  SHORTCUT_UNDERSTOOD,
  type ShortcutKind,
  statusText,
} from './shortcuts.js';

// Mycroft's core: the only voice the operator talks to in a thread it speaks
// for (`thread.core`). Each thing that happens in such a thread is one turn:
// the core reads it with the thread's record in front of it, says what it
// took it to mean, answers, and keeps the brief current. It holds nothing
// between turns; the record in the database is its memory.
//
// In this slice a turn is a line the operator typed, and the core can answer
// and keep the brief. It cannot start work yet: work items are only listed.
// Lines that must be answered at once and the same way every time (where
// things stand; stop, hold, go) are answered in code with no model call
// (shortcuts.ts). Every turn is recorded (core_turn), whichever answered it.

// Machines are not users: what the core writes is the System user's write.
let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  if (!system) system = createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

let model: CoreModel | null = null;
/** Put another model behind the core (a test, another provider). */
export function useCoreModel(other: CoreModel | null): void {
  model = other;
}
// Made on first use, so MYCROFT_CORE_MODEL is read when a line is, not at import.
const coreModel = (): CoreModel => model ?? claudeCoreModel();

// One turn at a time for each thread, in the order things happened, so two
// lines typed quickly are read one after the other against a record the first
// has already changed. Held in this process: one server speaks for a thread.
const queues = new Map<number, Promise<void>>();

const FAILED_REPLY =
  'I could not read that line just now. It is kept in this thread, and nothing was changed. Say it again and I will read it.';

/** The thread's record as the core reads it. */
async function recordOf(
  thread: ThreadRow,
): Promise<{ record: CoreRecord; briefId: number | null }> {
  const brief = await threadBriefService.findForThread(thread.id);
  const [amendments, items, questions, turns] = await Promise.all([
    brief ? briefAmendmentService.findForBrief(brief.id) : [],
    workItemService.findForThread(thread.id),
    operatorQuestionService.findOpenForThread(thread.id),
    coreTurnService.latestForThread(thread.id, RECENT_TURNS),
  ]);
  return {
    briefId: brief?.id ?? null,
    record: {
      title: thread.title,
      brief: brief ? { summary: brief.summary, wants: brief.wants } : null,
      amendments: amendments.map((a) => a.text),
      items: items.map((i) => ({ title: i.title, state: i.state })),
      questions: questions.map((q) => q.question),
      // Turns that failed said nothing worth reading back.
      turns: turns.filter((t) => t.ok).map((t) => ({ understood: t.understood, reply: t.reply })),
    },
  };
}

/** Write what a decision changes in the brief: the brief itself, and what amended it. */
async function keepBrief(
  thread: ThreadRow,
  briefId: number | null,
  decision: CoreDecision,
  entry: ThreadEntryRow | null,
  actor: Actor,
): Promise<void> {
  const change = decision.brief;
  if (decision.action !== 'set_brief' || !change) return;
  if (briefId === null) {
    // The first brief: what the model left out is filled from what it did say.
    await threadBriefService.create(
      {
        thread_id: thread.id,
        summary: change.summary ?? decision.understood,
        wants: change.wants ?? change.amendment ?? '',
      },
      actor,
    );
    return;
  }
  if (change.summary !== undefined || change.wants !== undefined)
    await threadBriefService.update(
      briefId,
      {
        ...(change.summary !== undefined ? { summary: change.summary } : {}),
        ...(change.wants !== undefined ? { wants: change.wants } : {}),
      },
      actor,
    );
  if (change.amendment)
    await briefAmendmentService.create(
      { brief_id: briefId, text: change.amendment, entry_id: entry?.id ?? null },
      actor,
    );
}

/** A stop, hold or go, carried out: what is running is stopped; a go lifts a stop. */
async function halt(
  kind: Exclude<ShortcutKind, 'status'>,
  thread: ThreadRow,
  record: CoreRecord,
  by: Actor,
): Promise<string> {
  const sessions = (await agentSessionService.findForThreads([thread.id])).filter(
    (s) => s.state !== 'ended',
  ).length;
  const running = sessions + record.items.filter((i) => i.state === 'working').length;
  const stopped = isHalted(thread.id);
  if (kind === 'go') {
    if (stopped) resume(thread.id);
    return haltText(kind, { title: thread.title, running, stopped, did: null });
  }
  // The operator's own act, so it is stamped with them, as /stop is.
  const did = running > 0 ? stoppedText(thread.title, await stopTree(thread, by)) : null;
  return haltText(kind, { title: thread.title, running, stopped, did });
}

async function runTurn(
  threadId: number,
  trigger: CoreTurnTrigger,
  entry: ThreadEntryRow | null,
  by: Actor | undefined,
): Promise<void> {
  const started = Date.now();
  const actor = await systemActor();
  const thread = await threadService.findById(threadId);
  if (!thread) return;
  const line = entry?.body ?? '';
  const { record, briefId } = await recordOf(thread);

  let turn: { action: string; understood: string; reply: string; model: string; ok: boolean };
  let calls: { job: string; model: string; ok: boolean; durationMs: number }[] = [];
  /** What is shown to the operator under their line. */
  let spoken: string;

  const shortcut = trigger === 'line' ? readShortcut(line) : null;
  if (shortcut) {
    const reply =
      shortcut === 'status'
        ? statusText(record)
        : await halt(shortcut, thread, record, by ?? actor);
    turn = {
      action: shortcut,
      understood: SHORTCUT_UNDERSTOOD[shortcut],
      reply,
      model: 'code',
      ok: true,
    };
    spoken = reply;
  } else {
    const using = coreModel();
    const asked = Date.now();
    try {
      const decision = await forThread(threadId, () => using.decide({ record, line }));
      calls = [{ job: 'core', model: using.name, ok: true, durationMs: Date.now() - asked }];
      await keepBrief(thread, briefId, decision, entry, actor);
      turn = {
        action: decision.action,
        understood: decision.understood,
        reply: decision.reply,
        model: using.name,
        ok: true,
      };
      // What it took the line to mean first, so a misreading shows at once.
      spoken = `${decision.understood}\n\n${decision.reply}`;
    } catch (error) {
      console.error('core could not read a line', threadId, error);
      calls = [{ job: 'core', model: using.name, ok: false, durationMs: Date.now() - asked }];
      turn = {
        action: 'failed',
        understood: '',
        reply: FAILED_REPLY,
        model: using.name,
        ok: false,
      };
      spoken = FAILED_REPLY;
    }
  }

  // Said in the thread the way Mycroft's own answers to a typed line are: as
  // what became of the line, which the console shows as Mycroft speaking.
  if (entry)
    await threadEntryService.update(entry.id, { outcome: spoken, doneAt: new Date() }, actor);
  await coreTurnService.create(
    {
      thread_id: threadId,
      trigger,
      entry_id: entry?.id ?? null,
      ...turn,
      calls,
      durationMs: Date.now() - started,
    },
    actor,
  );
  await threadService.update(threadId, { lastActivityAt: new Date() }, actor);
  await threadService.announce(threadId);
}

export const coreService = {
  /**
   * One turn of the core for a thread: something happened (`trigger`; a line
   * the operator typed carries its `entry`), and the core answers it. Turns of
   * one thread run one at a time, in order. `by` is who caused it, for acts
   * that are theirs (a stop); everything the core writes itself is the System
   * user's. Settles when the turn is recorded; never rejects for a model that
   * failed, which is recorded as a turn that was not ok.
   */
  turn(
    threadId: number,
    trigger: CoreTurnTrigger,
    entry: ThreadEntryRow | null,
    by?: Actor,
  ): Promise<void> {
    const before = queues.get(threadId) ?? Promise.resolve();
    const next = before.catch(() => undefined).then(() => runTurn(threadId, trigger, entry, by));
    queues.set(threadId, next);
    void next
      .catch(() => undefined)
      .finally(() => {
        if (queues.get(threadId) === next) queues.delete(threadId);
      });
    return next;
  },
};

// Lines typed in a thread the core speaks for come here (threads.service's say()).
onCoreLine((thread, entry, actor) => coreService.turn(thread.id, 'line', entry, actor));
