import { createSystemActor, type Actor } from '@hodor/core';
import type { CoreTurnTrigger } from '@app/shared/coreTurn/coreTurn.constants.js';
import type { Thread as ThreadRow } from '@app/shared/thread/thread.schemas.js';
import type { ThreadCoreView } from '@app/shared/thread/threadCore.js';
import type { ThreadEntry as ThreadEntryRow } from '@app/shared/threadEntry/threadEntry.schemas.js';
import type { WorkItem as WorkItemRow } from '@app/shared/workItem/workItem.schemas.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { bridgeService } from '../bridge/bridge.service.js';
import { briefAmendmentService } from '../briefAmendment/briefAmendment.service.js';
import { coreTurnService } from '../coreTurn/coreTurn.service.js';
import { loadService } from '../node/load.service.js';
import { operatorQuestionService } from '../operatorQuestion/operatorQuestion.service.js';
import { forThread } from '../ownCall/context.js';
import { resultPacketService } from '../resultPacket/resultPacket.service.js';
import { threadService } from '../thread/thread.service.js';
import { threadBriefService } from '../threadBrief/threadBrief.service.js';
import { threadEntryService } from '../threadEntry/threadEntry.service.js';
import { onWorkPacket } from '../threads/packets.service.js';
import { onCoreLine } from '../threads/threads.service.js';
import { workItemService } from '../workItem/workItem.service.js';
import { workLimitService } from '../workLimit/workLimit.service.js';
import { type CoreItem, type CoreRecord, RECENT_TURNS } from './context.js';
import { claudeCoreModel, type CoreDecision, type CoreModel, type CoreStep } from './model.js';
import { readOrder } from './order.js';
import {
  haltText,
  readShortcut,
  SHORTCUT_UNDERSTOOD,
  type ShortcutKind,
  statusText,
  undoText,
} from './shortcuts.js';
import { keptText, type WorkNews, workService } from './work.service.js';

// Mycroft's core: the only voice the operator talks to in a thread it speaks
// for (`thread.core`). Each thing that happens in such a thread is one turn:
// the core reads it with the thread's record in front of it, says what it
// took it to mean, answers, keeps the brief current, and directs the thread's
// work. It holds nothing between turns; the record in the database is its
// memory.
//
// A turn is set off by a line the operator typed, or by something that
// happened to the thread's work with nothing typed: a piece of work reported
// its result, or one came to a problem. The core does no work itself. It
// starts pieces of work, adds to them, stops them and starts them again with a
// change (work.service.ts), and workers do them (worker.ts).
//
// Lines that must be answered at once and the same way every time (where
// things stand; stop, hold, go; undo) are answered in code with no model call
// (shortcuts.ts). Every turn is recorded (core_turn), whichever answered it,
// and what it said is shown in the thread as Mycroft speaking: under the line
// that set it off, or by itself for a turn nothing typed set off.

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
function inTurn(threadId: number, work: () => Promise<void>): Promise<void> {
  const before = queues.get(threadId) ?? Promise.resolve();
  const next = before.catch(() => undefined).then(work);
  queues.set(threadId, next);
  void next
    .catch(() => undefined)
    .finally(() => {
      if (queues.get(threadId) === next) queues.delete(threadId);
    });
  return next;
}

const FAILED_REPLY =
  'I could not read that line just now. It is kept in this thread, and nothing was changed. Say it again and I will read it.';

/** What a work item's order asks, with any change made since. */
function askOf(item: WorkItemRow): string {
  const order = readOrder(item.order);
  return order.change ? `${order.ask} Changed to: ${order.change}` : order.ask;
}

/** The thread's record as the core reads it. */
async function recordOf(
  thread: ThreadRow,
): Promise<{ record: CoreRecord; briefId: number | null; items: WorkItemRow[] }> {
  const brief = await threadBriefService.findForThread(thread.id);
  const [amendments, items, questions, turns] = await Promise.all([
    brief ? briefAmendmentService.findForBrief(brief.id) : [],
    workItemService.findForThread(thread.id),
    operatorQuestionService.findOpenForThread(thread.id),
    coreTurnService.latestForThread(thread.id, RECENT_TURNS),
  ]);
  const listed: CoreItem[] = [];
  for (const i of items) {
    const packet =
      i.packet_id === null ? undefined : await resultPacketService.findById(i.packet_id);
    listed.push({
      id: i.id,
      title: i.title,
      state: i.state,
      ask: askOf(i),
      result: packet?.summary ?? null,
      note: i.note,
      replaces: i.replaces_id,
    });
  }
  return {
    briefId: brief?.id ?? null,
    items,
    record: {
      title: thread.title,
      brief: brief ? { summary: brief.summary, wants: brief.wants } : null,
      amendments: amendments.map((a) => a.text),
      items: listed,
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
  if (!change) return;
  try {
    await writeBrief(thread, briefId, decision, change, entry, actor);
  } finally {
    // Open consoles show the brief as it now stands, at once.
    await threadService.announce(thread.id);
  }
}

async function writeBrief(
  thread: ThreadRow,
  briefId: number | null,
  decision: CoreDecision,
  change: NonNullable<CoreDecision['brief']>,
  entry: ThreadEntryRow | null,
  actor: Actor,
): Promise<void> {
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

/** What carrying out a turn's steps came to. */
interface Done {
  /** Items to start once the turn is recorded. */
  launch: number[];
  /** What is added to the reply: where set-aside work was kept, and what could not be done. */
  notes: string[];
}

/**
 * Carry out what a decision does about the thread's work, in order. A step
 * that names an item the thread does not have, or that the record no longer
 * allows, is not done, and the reply says so: what the operator reads must
 * match what happened.
 */
async function carryOut(thread: ThreadRow, steps: CoreStep[], items: WorkItemRow[]): Promise<Done> {
  const done: Done = { launch: [], notes: [] };
  const find = async (id: number) =>
    items.some((i) => i.id === id) ? await workItemService.findById(id) : undefined;
  for (const step of steps) {
    try {
      if (step.do === 'start_work') {
        const order = await workService.orderFor(thread.id, step.title, step.ask);
        done.launch.push((await workService.add(thread, order)).id);
      } else if (step.do === 'hold') {
        await workService.hold(thread);
      } else if (step.do === 'resume') {
        done.launch.push(...(await workService.resume(thread)).map((i) => i.id));
      } else {
        const item = await find(step.work);
        if (!item) {
          done.notes.push(
            'One thing I meant to do was not done: I named a piece of work this thread does not have.',
          );
        } else if (step.do === 'pass_note') {
          if (!(await workService.passNote(item, step.text)))
            done.notes.push(
              `I could not add that to "${item.title}": it is no longer under way. Say so if you want it started again with this added.`,
            );
        } else if (step.do === 'stop_work') {
          const { kept } = await workService.setAside(item, 'Set aside: you stopped it.');
          const where = keptText(kept);
          if (where) done.notes.push(`What "${item.title}" had done is kept: ${where}.`);
        } else {
          const { fresh, kept } = await workService.restart(thread, item, step.change, step.title);
          done.launch.push(fresh.id);
          const where = keptText(kept);
          done.notes.push(
            where
              ? `What "${item.title}" had done is kept: ${where}. Say "undo" to go back to it.`
              : `"${item.title}" had made nothing yet, so nothing was lost. Say "undo" to go back to it.`,
          );
        }
      }
    } catch (error) {
      console.error('core could not carry out a step', thread.id, step.do, error);
      done.notes.push(
        `One thing I meant to do failed (${step.do.replace('_', ' ')}): ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  return done;
}

/** A line answered in code: what is said, and the items to start afterwards. */
async function shortcutReply(
  kind: ShortcutKind,
  thread: ThreadRow,
  record: CoreRecord,
): Promise<{ reply: string; launch: number[] }> {
  if (kind === 'status') return { reply: statusText(record), launch: [] };
  if (kind === 'undo') {
    // Only straight after a restart: anything said since stands in the way.
    const [last] = await coreTurnService.latestForThread(thread.id, 1);
    const undone = last?.action.split(',').includes('restart_work')
      ? await workService.undo(thread)
      : null;
    return {
      reply: undoText({
        undone: undone
          ? { back: undone.back.title, dropped: undone.dropped.title, kept: keptText(undone.kept) }
          : null,
      }),
      launch: undone ? [undone.back.id] : [],
    };
  }
  if (kind === 'go') {
    const going = await workService.resume(thread);
    return {
      reply: haltText('go', { title: thread.title, pieces: going.map((i) => i.title) }),
      launch: going.map((i) => i.id),
    };
  }
  const held = await workService.hold(thread);
  return {
    reply: haltText(kind, { title: thread.title, pieces: held.map((i) => i.title) }),
    launch: [],
  };
}

async function runTurn(
  threadId: number,
  trigger: CoreTurnTrigger,
  entry: ThreadEntryRow | null,
  happened: string | undefined,
): Promise<void> {
  const started = Date.now();
  const actor = await systemActor();
  const thread = await threadService.findById(threadId);
  if (!thread) return;
  const line = entry?.body ?? '';
  const { record, briefId, items } = await recordOf(thread);

  let turn: { action: string; understood: string; reply: string; model: string; ok: boolean };
  let calls: { job: string; model: string; ok: boolean; durationMs: number }[] = [];
  /** What is shown to the operator: under their line, or by itself. */
  let spoken: string;
  let launch: number[] = [];

  const shortcut = trigger === 'line' ? readShortcut(line) : null;
  if (shortcut) {
    const answered = await shortcutReply(shortcut, thread, record);
    launch = answered.launch;
    turn = {
      action: shortcut,
      understood: SHORTCUT_UNDERSTOOD[shortcut],
      reply: answered.reply,
      model: 'code',
      ok: true,
    };
    spoken = answered.reply;
  } else {
    const using = coreModel();
    const asked = Date.now();
    try {
      const decision = await forThread(threadId, () =>
        using.decide({ record, line, ...(happened === undefined ? {} : { happened }) }),
      );
      calls = [{ job: 'core', model: using.name, ok: true, durationMs: Date.now() - asked }];
      await keepBrief(thread, briefId, decision, entry, actor);
      const done = await carryOut(thread, decision.steps ?? [], items);
      launch = done.launch;
      const reply = [decision.reply, ...done.notes].join('\n\n');
      turn = {
        action: decision.action,
        understood: decision.understood,
        reply,
        model: using.name,
        ok: true,
      };
      // To a line: what it took the line to mean first, so a misreading shows
      // at once. With nothing typed there is nothing to have misread.
      spoken = trigger === 'line' ? `${decision.understood}\n\n${reply}` : reply;
    } catch (error) {
      console.error('core could not take its turn', threadId, trigger, error);
      calls = [{ job: 'core', model: using.name, ok: false, durationMs: Date.now() - asked }];
      // What happened is still told, as it was handed over, when it could not
      // be put in the core's own words: a result must not go unseen.
      const reply = happened === undefined ? FAILED_REPLY : happened;
      turn = { action: 'failed', understood: '', reply, model: using.name, ok: false };
      spoken = reply;
    }
  }

  // Said in the thread as Mycroft speaking. To a line it is what became of
  // the line; with nothing typed, the turn's own record is what the thread's
  // history shows (threads.service's transcript reads core_turn).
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
  // Workers are started once the answer is on record, so the operator never
  // waits on a start to read what was understood.
  for (const id of launch) void workService.launch(id);
}

/** Tell the operator of something that happened to the thread's work, as a turn of its own. */
function tell(trigger: CoreTurnTrigger, news: WorkNews): void {
  void coreService
    .turn(news.item.thread_id, trigger, null, undefined, news.told)
    .catch((error) => console.error('core turn failed', news.item.thread_id, error));
}

export const coreService = {
  /** A thread's brief, what changed it, and its work items, for the console. */
  async view(threadId: number): Promise<ThreadCoreView> {
    const brief = await threadBriefService.findForThread(threadId);
    const [amendments, items] = await Promise.all([
      brief ? briefAmendmentService.findForBrief(brief.id) : [],
      workItemService.findForThread(threadId),
    ]);
    return {
      brief: brief ? { id: brief.id, summary: brief.summary, wants: brief.wants } : null,
      amendments: amendments.map((a) => ({ id: a.id, text: a.text })),
      items: items.map((i) => ({
        id: i.id,
        title: i.title,
        state: i.state,
        replaces_id: i.replaces_id,
        work_thread_id: i.workThread_id,
      })),
    };
  },

  /**
   * One turn of the core for a thread: something happened (`trigger`), and
   * the core answers it. A line the operator typed carries its `entry`;
   * anything else carries `happened`, what took place in words. Turns of one
   * thread run one at a time, in order. Settles when the turn is recorded;
   * never rejects for a model that failed, which is recorded as a turn that
   * was not ok.
   */
  turn(
    threadId: number,
    trigger: CoreTurnTrigger,
    entry: ThreadEntryRow | null,
    _by?: Actor,
    happened?: string,
  ): Promise<void> {
    return inTurn(threadId, () => runTurn(threadId, trigger, entry, happened));
  },

  /**
   * An item's worker is gone with nothing handed back (its process ended, or
   * the stalled check found it dead). Started again once from its order,
   * saying nothing; after that the operator is told it is a problem. Takes
   * its place among the thread's turns, so it never runs across one.
   */
  async lost(itemId: number, sessionId?: number): Promise<'restarted' | 'problem' | null> {
    const item = await workItemService.findById(itemId);
    if (!item) return null;
    let came: 'restarted' | 'problem' | null = null;
    await inTurn(item.thread_id, async () => {
      const news = await workService.lost(itemId, sessionId);
      if (news === 'restarted' || news === null) {
        came = news;
        return;
      }
      came = 'problem';
      await runTurn(item.thread_id, 'stalled', null, news.told);
    });
    return came;
  },
};

// Lines typed in a thread the core speaks for come here (threads.service's say()).
onCoreLine((thread, entry, actor) => coreService.turn(thread.id, 'line', entry, actor));

// A worker's packet (threads/packets.service.ts): recorded on its item, and
// the operator is told what came of it. Not waited on: the worker's own call
// is answered at once.
onWorkPacket(async (session, packet) => {
  const news = await workService.packet(session, packet);
  if (news) tell('packet', news);
});

// A worker's turn ended (bridge.service.ts): one that handed nothing back is
// told once to do so, and is a problem the second time.
bridgeService.onWorkTurnEnded(async (session, said) => {
  const ended = await workService.turnEnded(session, said);
  if (!ended) return null;
  if ('keep' in ended) return ended.keep;
  tell('stalled', ended);
  return null;
});

// A worker's process ended. With nothing handed back its piece is started
// again once from its order, and after that it is a problem.
bridgeService.onWorkGone(async (session) => {
  if (session.thread_id === null) return;
  const item = await workItemService.findForWorkThread(session.thread_id);
  if (!item) return;
  await coreService.lost(item.id, session.id);
});

// A piece of work that could not be started.
workService.onTrouble((_threadId, news) => tell('stalled', news));

// Room for more work may have been made: a worker stopped, a limit was
// raised, the node quietened. Items waiting for room are tried again.
let trying = false;
function tryWaiting(): void {
  if (trying) return;
  trying = true;
  void workService
    .startWaiting()
    .catch(() => undefined)
    .finally(() => {
      trying = false;
    });
}
agentSessionService.onStoppedWorking(tryWaiting);
workLimitService.onChanged(tryWaiting);
loadService.onRead(tryWaiting);
