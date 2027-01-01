import { createSystemActor, type Actor } from '@hodor/core';
import { existsSync } from 'node:fs';
import { basename } from 'node:path';
import type { CoreTurnTrigger } from '@app/shared/coreTurn/coreTurn.constants.js';
import type { Delivery as DeliveryRow } from '@app/shared/delivery/delivery.schemas.js';
import type { QuestionOption } from '@app/shared/operatorQuestion/question.js';
import type { Thread as ThreadRow } from '@app/shared/thread/thread.schemas.js';
import type { ThreadCoreView } from '@app/shared/thread/threadCore.js';
import type { ThreadEntry as ThreadEntryRow } from '@app/shared/threadEntry/threadEntry.schemas.js';
import type { WorkItem as WorkItemRow } from '@app/shared/workItem/workItem.schemas.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { bridgeService } from '../bridge/bridge.service.js';
import { briefAmendmentService } from '../briefAmendment/briefAmendment.service.js';
import { busMessageService } from '../busMessage/busMessage.service.js';
import { coreTurnService } from '../coreTurn/coreTurn.service.js';
import { deliveryService } from '../delivery/delivery.service.js';
import { instructionPartService } from '../instructionPart/instructionPart.service.js';
import { modelOptionService } from '../modelOption/modelOption.service.js';
import { loadService } from '../node/load.service.js';
import { operatorQuestionService } from '../operatorQuestion/operatorQuestion.service.js';
import { forThread } from '../ownCall/context.js';
import { planService } from '../plan/plan.service.js';
import { projectFolderService } from '../projectFolder/projectFolder.service.js';
import { planStepService } from '../planStep/planStep.service.js';
import {
  isCoreAsk,
  onCoreAskTyped,
  onQuestionAction,
  questionsService,
} from '../questions/questions.service.js';
import { resultPacketService } from '../resultPacket/resultPacket.service.js';
import { threadService } from '../thread/thread.service.js';
import { threadBriefService } from '../threadBrief/threadBrief.service.js';
import { threadEntryService } from '../threadEntry/threadEntry.service.js';
import { onWorkPacket } from '../threads/packets.service.js';
import { messageKey } from '../threads/readyWords.js';
import { onCoreLine, onGo, threadsService } from '../threads/threads.service.js';
import { git } from '../threads/workspace.js';
import { threadWorktreeService } from '../threadWorktree/threadWorktree.service.js';
import { workItemService } from '../workItem/workItem.service.js';
import { workLimitService } from '../workLimit/workLimit.service.js';
import {
  type CoreItem,
  type CoreRecord,
  type CoreSkill,
  RECENT_TURNS,
  SKILL_TURNS,
} from './context.js';
import { sessionEventService } from '../sessionEvent/sessionEvent.service.js';
import { activityText } from './activity.js';
import { deliveryLine, deliveryWords, inMotion } from './delivery.js';
import {
  FROM_MESSAGE,
  type MessageFacts,
  messageHappened,
  type MessageRepo,
  messageStep,
  quietUnderstood,
} from './message.js';
import {
  claudeCoreModel,
  type CoreAsk,
  type CoreDecision,
  type CoreMerge,
  type CoreModel,
  type CoreStep,
  MAX_CHOICES,
} from './model.js';
import { modelNamed, readOrder } from './order.js';
import { PLAN_CHOICES, type PlanChoice, planTroubleHappened, planTroubleQuestion } from './plan.js';
import { corePlanService, type StepTrouble } from './plan.service.js';
import {
  haltText,
  lastWasRestart,
  mergeNumber,
  readChoice,
  readShortcut,
  SHORTCUT_UNDERSTOOD,
  type ShortcutKind,
  statusText,
  undoText,
} from './shortcuts.js';
import { type GroupPiece, groupHappened, telling } from './telling.js';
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
// its result, one came to a problem, or a worker sent Mycroft a message in
// place of its result (message.ts). The core does no work itself. It
// starts pieces of work, adds to them, stops them and starts them again with a
// change (work.service.ts), and workers do them (worker.ts).
//
// A piece of work that stops on something only the operator can settle is
// put to them as a question of the core's own, in the thread, with at most
// three choices said as outcomes (the yellow box shows it). A choice picked
// by number, there or typed, is carried out in code; anything else typed is
// read by the model first, which may take it as a choice, as something else
// wanted, or as a question back, which leaves the question open.
//
// The core can take up a skill from the library (an instruction part of kind
// `skill`): it sees only an index of them until it does, and then the skill's
// text and the conversation held under it are carried from turn to turn
// (core_turn.skill) until the skill is finished or the operator moves on.
//
// Lines that must be answered at once and the same way every time (where
// things stand; stop, hold, go; undo; a choice by number) are answered in
// code with no model call (shortcuts.ts). Every turn is recorded (core_turn), whichever answered it,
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

type QuestionRow = Awaited<ReturnType<typeof operatorQuestionService.findOpenForThread>>[number];

/** A question the core put to the operator, still open. */
interface OpenAsk {
  row: QuestionRow;
  /**
   * What it is about: a piece of work that stopped on something, finished
   * work that could not be delivered, the thread handed over to look at, or
   * a step of its plan that failed or was set aside.
   */
  about: 'item' | 'delivery' | 'handover' | 'plan';
  /** The work item it is about. */
  item: number | null;
  choices: QuestionOption[];
  /**
   * The choice that takes the operator's own words (send it back with their
   * notes, change something), numbered from 1; null when words are carried
   * out as the piece's next ask instead.
   */
  wordsGoTo: number | null;
}

/** The oldest open question the core itself asked in a thread, if any. */
function openAskOf(questions: QuestionRow[]): OpenAsk | null {
  const row = questions.find((q) => isCoreAsk(q));
  if (!row) return null;
  const choices = row.options as QuestionOption[];
  const piece = choices.find((o) => o.action?.do === 'continue_work')?.action;
  if (piece?.do === 'continue_work')
    return { row, about: 'item', item: piece.item, choices, wordsGoTo: null };
  // About a step of the plan: its three choices take no words of their own,
  // so anything typed is read by the model as a line.
  if (choices.some((o) => o.action?.do === 'core_choice' && o.action.about === 'plan'))
    return { row, about: 'plan', item: null, choices, wordsGoTo: null };
  const handover = choices.findIndex(
    (o) =>
      (o.action?.do === 'core_choice' && o.action.choice === 'change') ||
      (o.action?.do === 'release_batch' && o.action.core === 'change'),
  );
  if (handover >= 0)
    return { row, about: 'handover', item: null, choices, wordsGoTo: handover + 1 };
  const back = choices.findIndex(
    (o) =>
      (o.action?.do === 'core_choice' && o.action.choice === 'send_back') ||
      (o.action?.do === 'settle_delivery' && o.action.how === 'send_back'),
  );
  return { row, about: 'delivery', item: null, choices, wordsGoTo: back >= 0 ? back + 1 : null };
}

/** A skill in the library, as far as the core needs it. */
interface LibrarySkill {
  name: string;
  summary: string;
  body: string;
}

/** The skills the core may take up in a thread: everyone's, and the thread's project's own. */
async function skillsFor(thread: ThreadRow): Promise<LibrarySkill[]> {
  return (await instructionPartService.findLive())
    .filter(
      (p) =>
        p.kind === 'skill' &&
        (p.layer === 'instance' ||
          (p.layer === 'project' && p.project_id !== null && p.project_id === thread.project_id)),
    )
    .map((p) => ({ name: p.name, summary: p.summary?.trim() || p.title, body: p.body }));
}

/**
 * The skill a thread's latest turn left in use, with the conversation held
 * under it: the lines typed and what was said back, over the unbroken run of
 * turns that carried it. Null when none is in use, or it is no longer in the
 * library.
 */
async function skillInUse(threadId: number, skills: LibrarySkill[]): Promise<CoreSkill | null> {
  const turns = await coreTurnService.latestForThread(threadId, SKILL_TURNS);
  const name = turns.at(-1)?.skill ?? null;
  const skill = name === null ? undefined : skills.find((k) => k.name === name);
  if (!skill) return null;
  const run: typeof turns = [];
  for (let i = turns.length - 1; i >= 0 && turns[i]?.skill === name; i--)
    run.unshift(turns[i] as (typeof turns)[number]);
  const dialogue: CoreSkill['dialogue'] = [];
  for (const turn of run) {
    if (turn.trigger !== 'line' || !turn.ok || turn.entry_id === null) continue;
    const entry = await threadEntryService.findById(turn.entry_id);
    if (entry) dialogue.push({ said: entry.body, replied: turn.reply });
  }
  return { name: skill.name, text: skill.body, dialogue };
}

/** The thread's record as the core reads it. */
// DISPLAY LIMIT, not measured: how many of a worker's latest events are read
// for its latest steps (many events are not steps).
const EVENTS_READ = 40;

async function recordOf(thread: ThreadRow): Promise<{
  record: CoreRecord;
  briefId: number | null;
  items: WorkItemRow[];
  ask: OpenAsk | null;
  skills: LibrarySkill[];
}> {
  const brief = await threadBriefService.findForThread(thread.id);
  const [amendments, items, questions, turns, repos, skills, deliveries, plan, folders] =
    await Promise.all([
      brief ? briefAmendmentService.findForBrief(brief.id) : [],
      workItemService.findForThread(thread.id),
      operatorQuestionService.findOpenForThread(thread.id),
      // Turns that were only put on record, with nothing said, are not read back.
      coreTurnService.latestSpokenForThread(thread.id, RECENT_TURNS),
      workService.reposOf(thread),
      skillsFor(thread),
      deliveryService.findForThread(thread.id) as Promise<DeliveryRow[]>,
      corePlanService.lines(thread.id),
      projectFolderService.findAll(),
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
      // Under way: what its worker's session has recorded of late, so the
      // core can say where the piece is up to and not only that it is going.
      ...(i.state === 'working' && i.session_id !== null
        ? {
            activity:
              activityText(
                await sessionEventService.findLatestForSession(i.session_id, EVENTS_READ),
                new Date(),
              ) ?? 'its worker has started and has recorded no step yet',
          }
        : {}),
    });
  }
  const ask = openAskOf(questions);
  return {
    briefId: brief?.id ?? null,
    items,
    ask,
    skills,
    record: {
      title: thread.title,
      brief: brief ? { summary: brief.summary, wants: brief.wants } : null,
      amendments: amendments.map((a) => a.text),
      items: listed,
      questions: questions.map((q) => q.question),
      // Turns that failed said nothing worth reading back.
      turns: turns.filter((t) => t.ok).map((t) => ({ understood: t.understood, reply: t.reply })),
      repos,
      otherRepos: [...new Set(folders.map((f) => basename(f.path)))]
        .filter((name) => !repos.includes(name))
        .sort(),
      plan,
      // Where the finished work stands on its way to delivered, repo by repo.
      deliveries: deliveries.map(deliveryLine),
      delivering: deliveries.some(inMotion),
      ask: ask
        ? {
            work: ask.item,
            question: ask.row.question,
            choices: ask.choices.map((c) => c.label),
            ...(ask.about === 'item' ? {} : { about: ask.about }),
          }
        : null,
      skills: skills.map(({ name, summary }) => ({ name, summary })),
      skill: await skillInUse(thread.id, skills),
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

/** The model in the catalogue a piece of work can run on that a name stands for; null when there is none. */
async function modelFor(said: string): Promise<string | null> {
  return modelNamed(
    said,
    (await modelOptionService.findEnabled())
      .filter((m) => m.runtime === 'claude_code')
      .map((m) => m.name),
  );
}

/**
 * Plan steps as the model gave them, with only what there is: skills the
 * library has, and a model the catalogue has (else the usual routing chooses).
 */
async function knownSteps<S extends { skills?: string[]; model?: string }>(
  steps: S[],
  skills: LibrarySkill[],
): Promise<S[]> {
  const out: S[] = [];
  for (const step of steps) {
    const { skills: named, model: said, ...rest } = step;
    const have = (named ?? []).filter((name) => skills.some((k) => k.name === name));
    const model = said ? await modelFor(said) : null;
    out.push({
      ...(rest as S),
      ...(have.length > 0 ? { skills: have } : {}),
      ...(model ? { model } : {}),
    });
  }
  return out;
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
async function carryOut(
  thread: ThreadRow,
  steps: CoreStep[],
  items: WorkItemRow[],
  skills: LibrarySkill[],
  /** The line the steps come from, when one was typed: pieces of one line are told of together. */
  entry: ThreadEntryRow | null,
): Promise<Done> {
  const done: Done = { launch: [], notes: [] };
  const find = async (id: number) =>
    items.some((i) => i.id === id) ? await workItemService.findById(id) : undefined;
  for (const step of steps) {
    try {
      if (step.do === 'start_work') {
        // Only skills the library has are named to a worker.
        const named = (step.skills ?? []).filter((name) => skills.some((k) => k.name === name));
        // The repos it names, as the thread and this machine know them.
        const repos = step.scratch
          ? []
          : (await workService.namedRepos(thread, step.repos ?? [])).repos;
        // A model the operator asked for, as the catalogue names it; one it
        // does not have is said so, and the usual routing chooses.
        const model = step.model ? await modelFor(step.model) : null;
        if (step.model && !model)
          done.notes.push(
            `I know no model called "${step.model}" that a piece of work can run on, so "${step.title}" runs on the usual choice.`,
          );
        const order = await workService.orderFor(thread.id, step.title, step.ask, {
          ...(step.scratch ? { scratch: true } : {}),
          ...(repos.length > 0 ? { repos } : {}),
          ...(named.length > 0 ? { skills: named } : {}),
          ...(model ? { model } : {}),
          ...(step.tell ? { tell: true } : {}),
          ...(entry ? { line: entry.id } : {}),
        });
        done.launch.push((await workService.add(thread, order)).id);
        // A failed piece this one takes over from no longer stands as a
        // problem. Only a piece that has a problem: live work is never
        // ended by a new piece starting.
        const covered = step.covers === undefined ? undefined : await find(step.covers);
        if (covered?.state === 'problem')
          await workService.setAside(covered, `Set aside: "${step.title}" does what it was for.`);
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
          // A model the operator named for the fresh piece, read against what exists.
          const model = step.model ? await modelFor(step.model) : null;
          if (step.model && !model)
            done.notes.push(
              `I know no model called "${step.model}" that a piece of work can run on, so "${step.title ?? item.title}" runs on the usual choice.`,
            );
          const { fresh, kept } = await workService.restart(
            thread,
            item,
            step.change,
            step.title,
            undefined,
            model ?? undefined,
          );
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
  line: string,
  actor: Actor,
): Promise<{ reply: string; launch: number[] }> {
  if (kind === 'status') return { reply: statusText(record), launch: [] };
  if (kind === 'merge')
    return {
      reply: mergeGo
        ? await mergeGo(thread, { how: 'now', pr: mergeNumber(line) }, actor)
        : 'Merging is not set up here, so nothing was merged.',
      launch: [],
    };
  if (kind === 'undo') {
    // Only straight after a restart: anything said since stands in the way.
    // A turn with nothing said (a worker's message put on record) does not.
    const undone = lastWasRestart(await coreTurnService.latestSpokenForThread(thread.id, 1))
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

// Threads in which a turn of the core is itself answering a question right
// now: what the question's action then does is part of that turn, not a turn
// of its own, and words handed to questions.service are not sent back here.
const answering = new Set<number>();
// Pieces of work a question's answer started while such a turn ran, for the
// turn to launch once it is on record.
const started = new Map<number, number[]>();

/**
 * Carry a piece of work on after the operator settled what it stopped on:
 * a fresh piece takes its place with `change` as what it is now to do, and
 * picks up from what the old one left. With no change the piece is left set
 * aside. Returns what was done, in the core's words, and the item to launch.
 */
async function continueWork(
  itemId: number,
  change: string | undefined,
): Promise<{ text: string; launch: number[] }> {
  const item = await workItemService.findById(itemId);
  const thread = item ? await threadService.findById(item.thread_id) : undefined;
  if (!item || !thread)
    return { text: 'That piece of work is no longer there, so nothing was started.', launch: [] };
  if (!change) {
    const { kept } = await workService.setAside(item, 'Set aside: you chose to leave it.');
    const where = keptText(kept);
    return {
      text: `I have left "${item.title}" as it is and set it aside${where ? `; what it had done is kept: ${where}` : ''}. Nothing more is started.`,
      launch: [],
    };
  }
  const { fresh } = await workService.restart(
    thread,
    item,
    change,
    undefined,
    'Set aside: carried on in a fresh piece of work with your answer.',
  );
  return {
    text: `I have carried "${item.title}" on with your answer, as a fresh piece of work that picks up from what was already done.`,
    launch: [fresh.id],
  };
}

/**
 * Answer the open question from inside a turn: a choice by its number, or the
 * operator's own words with what they mean for the piece (`change`). Goes
 * through questions.service, so the answer is recorded and told as any other
 * is. Returns what was done, and the items to launch.
 */
async function takeAnswer(
  thread: ThreadRow,
  ask: OpenAsk,
  how: { option: number } | { text: string; change: string },
  actor: Actor,
): Promise<{ text: string; launch: number[] }> {
  answering.add(thread.id);
  started.delete(thread.id);
  try {
    if ('option' in how) {
      const done = await questionsService.answer(ask.row.id, { option: how.option }, actor);
      return {
        text: done?.message || 'That question was already settled.',
        launch: started.get(thread.id) ?? [],
      };
    }
    // Their own words on a delivery that is stuck, or on the thread handed
    // over, go to the choice that takes words (send it back with these notes;
    // change this), and are carried out as that choice is.
    if (ask.wordsGoTo !== null) {
      const done = await questionsService.answer(
        ask.row.id,
        { option: ask.wordsGoTo, text: how.change },
        actor,
      );
      return {
        text: done?.message || 'That question was already settled.',
        launch: started.get(thread.id) ?? [],
      };
    }
    const done = await questionsService.answer(ask.row.id, { text: how.text }, actor);
    if (!done?.ok)
      return { text: done?.message ?? 'That question was already settled.', launch: [] };
    if (ask.item === null) return { text: 'Your answer is on record.', launch: [] };
    const carried = await continueWork(
      ask.item,
      `The operator was asked: ${ask.row.question}\n\nThey answered in their own words: ${how.text}\n\nWhat to do now: ${how.change}`,
    );
    await operatorQuestionService.update(ask.row.id, { outcome: carried.text }, actor);
    return carried;
  } finally {
    answering.delete(thread.id);
    started.delete(thread.id);
  }
}

/**
 * Put a question to the operator about a piece of work that stopped on
 * something only they can settle: a question of Mycroft's own, in the thread
 * the piece belongs to, with at most three choices, each carrying what the
 * piece is to do if it is chosen. The console shows it in the yellow box.
 * With nothing usable from the model, the worker's own question is asked,
 * with the one choice of leaving the piece as it is.
 */
async function raiseAsk(
  thread: ThreadRow,
  item: WorkItemRow,
  ask: CoreAsk | null,
  actor: Actor,
): Promise<void> {
  // One question for one piece: an earlier one about it is taken back.
  for (const q of await operatorQuestionService.findOpenForThread(thread.id))
    if (openAskOf([q])?.about === 'item' && openAskOf([q])?.item === item.id)
      await operatorQuestionService.update(
        q.id,
        { status: 'withdrawn', outcome: 'Asked again.' },
        actor,
      );
  const question = ask?.question ?? item.note ?? `"${item.title}" needs you to decide something.`;
  const options: QuestionOption[] = (ask?.choices ?? []).slice(0, MAX_CHOICES).map((c) => ({
    label: c.label,
    action: {
      do: 'continue_work',
      item: item.id,
      ...(c.next
        ? {
            change: `The operator was asked: ${question}\n\nThey chose: ${c.label}\n\nWhat to do now: ${c.next}`,
          }
        : {}),
    },
  }));
  if (options.length === 0)
    options.push({
      label: 'Leave it as it is',
      detail:
        'The piece is set aside and nothing more is started. Or say what you want in your own words.',
      action: { do: 'continue_work', item: item.id },
    });
  await operatorQuestionService.create(
    {
      session_id: null,
      thread_id: thread.id,
      question,
      options,
      recommended:
        ask?.recommended !== undefined && ask.recommended <= options.length
          ? String(ask.recommended)
          : null,
      blocking: false,
      status: 'open',
      answer: null,
      answeredAt: null,
      outcome: null,
    },
    actor,
  );
}

// How many skills one turn may take up one after another: the one asked for,
// and the one that one's text points at. A bound on a loop, not a measure.
const SKILL_HOPS = 2;

/** What a turn came to, as it is recorded. */
interface Turn {
  action: string;
  understood: string;
  reply: string;
  model: string;
  ok: boolean;
}

/**
 * Put a turn on record and show it. To a line it is what became of the line;
 * with nothing typed, the turn's own record is what the thread's history
 * shows (threads.service's transcript reads core_turn).
 */
async function recordTurn(
  threadId: number,
  trigger: CoreTurnTrigger,
  entry: ThreadEntryRow | null,
  turn: Turn,
  more: {
    spoken: string;
    calls: { job: string; model: string; ok: boolean; durationMs: number }[];
    startedAt: number;
    skill: string | null;
    /** Nothing was said: the turn is on record only, and the thread is not marked as having moved. */
    quiet?: boolean;
  },
  actor: Actor,
): Promise<void> {
  if (entry)
    await threadEntryService.update(entry.id, { outcome: more.spoken, doneAt: new Date() }, actor);
  await coreTurnService.create(
    {
      thread_id: threadId,
      trigger,
      entry_id: entry?.id ?? null,
      ...turn,
      calls: more.calls,
      durationMs: Date.now() - more.startedAt,
      skill: more.skill,
    },
    actor,
  );
  if (more.quiet) return;
  await threadService.update(threadId, { lastActivityAt: new Date() }, actor);
  await threadService.announce(threadId);
}

/** A worker's message that a turn of the core is reading (message.ts). */
interface MessageAbout {
  /** The piece its worker is doing. */
  item: number;
  /** The worker that sent it. */
  session: { id: number; thread_id: number | null };
  text: string;
}

/**
 * Take a worker's message as its piece's packet: its result, or the question
 * it stopped on. The packet is recorded for the worker and taken in as one it
 * filed itself would be, so the piece comes to rest, its worker is ended and
 * its repo work is delivered, with no further turn of the worker. Null when
 * the piece is no longer under way: it came to rest some other way meanwhile.
 */
async function takeMessageAs(
  about: MessageAbout,
  kind: 'result' | 'needs_decision',
): Promise<WorkNews | null> {
  const item = await workItemService.findById(about.item);
  if (item?.state !== 'working' || item.workThread_id === null) return null;
  // In hand from before its record changes, as a packet being taken in is.
  itemsInHand.add(item.id);
  let news: WorkNews | null = null;
  try {
    const packet = await resultPacketService.record(
      {
        thread_id: item.workThread_id,
        session_id: about.session.id,
        kind,
        source: 'agent',
        summary: about.text.trim(),
        body: FROM_MESSAGE,
        details: null,
      },
      await systemActor(),
    );
    news = await workService.packet(
      { id: about.session.id, thread_id: item.workThread_id },
      packet,
    );
    if (news && news.item.planStep_id !== null)
      await corePlanService.advance(news.item.thread_id).catch(() => undefined);
  } finally {
    if (!news) itemsInHand.delete(item.id);
  }
  return news;
}

/**
 * A turn Mycroft's own machinery sets off whose shape is fixed by code: the
 * model only puts it in words. Finished work that could not be delivered,
 * and the thread handed over to the operator (deliver.service.ts). Such a
 * turn changes no brief and starts no work, whatever the model answers.
 */
export interface FixedTurn {
  /** What is recorded as done by the turn. */
  action: string;
  /** Whether what set the turn off still holds when its place among the thread's turns comes. */
  still(): Promise<boolean>;
  /** What is said, from the model's words; null when the model gave none. */
  speak(reply: string | null, decision: CoreDecision | null): string;
  /**
   * What is done once the words are on record and shown: the question that
   * goes with them. The message is in the conversation before its question
   * appears, never the other way round.
   */
  after(decision: CoreDecision | null, actor: Actor): Promise<void>;
}

async function runTurn(
  threadId: number,
  trigger: CoreTurnTrigger,
  entry: ThreadEntryRow | null,
  happened: string | undefined,
  /** The work item that stopped on something only the operator can settle, when that is what happened. */
  asksAbout?: number,
  fixed?: FixedTurn,
  /** The line is read a second time: a restart cut its first reading short. */
  again = false,
  /** The worker's message the turn reads, when that is what happened. */
  message?: MessageAbout,
): Promise<void> {
  const startedAt = Date.now();
  const actor = await systemActor();
  const thread = await threadService.findById(threadId);
  if (!thread) return;
  if (fixed && !(await fixed.still())) return;
  const line = entry?.body ?? '';
  const { record, briefId, items, ask, skills } = await recordOf(thread);
  const asking = asksAbout === undefined ? undefined : items.find((i) => i.id === asksAbout);

  let turn: Turn;
  let calls: { job: string; model: string; ok: boolean; durationMs: number }[] = [];
  /** What is shown to the operator: under their line, or by itself. */
  let spoken: string;
  let launch: number[] = [];
  // The question the turn puts to the operator, raised once its words are on
  // record: the message is in the conversation before the yellow box appears.
  let afterRecord: (() => Promise<void>) | null = null;
  // The skill in use when the turn ends: as it was, unless the model takes one up or ends it.
  let skill = record.skill?.name ?? null;
  // Nothing of the turn is shown: it is put on record only (a worker's message that needs nothing of the operator).
  let quiet = false;
  // A piece the turn itself told the operator of, marked as dealt with once the turn is on record.
  let toldOf: number | null = null;

  const choice = trigger === 'line' && ask ? readChoice(line, ask.choices.length) : null;
  const read = trigger === 'line' && choice === null ? readShortcut(line) : null;
  // The thread handed over, its question open: "merge it" is that question's
  // first choice, and is read as its answer.
  const shortcut = read === 'merge' && ask?.about === 'handover' ? null : read;
  if (choice !== null && ask) {
    // A choice by its number: carried out as the question's own data says.
    const done = await takeAnswer(thread, ask, { option: choice }, actor);
    launch = done.launch;
    turn = {
      action: 'take_answer',
      understood: `You chose ${choice}: ${ask.choices[choice - 1]?.label ?? ''}`,
      reply: done.text,
      model: 'code',
      ok: true,
    };
    spoken = `${turn.understood}\n\n${done.text}`;
  } else if (shortcut) {
    const answered = await shortcutReply(shortcut, thread, record, line, actor);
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
    let asked = Date.now();
    const decide = (rec: CoreRecord) =>
      forThread(threadId, () =>
        using.decide({
          record: rec,
          line,
          ...(happened === undefined ? {} : { happened }),
          ...(again ? { again: true } : {}),
        }),
      );
    try {
      let decision = await decide(record);
      calls = [{ job: 'core', model: using.name, ok: true, durationMs: Date.now() - asked }];
      // A skill taken up: read again with its text in front of the model, so
      // this same turn already follows it. A skill whose text only points at
      // another (grill-me says to use grilling) is followed to that one.
      for (let hop = 0; hop < SKILL_HOPS; hop++) {
        const wanted = skills.find((k) => k.name === decision.useSkill);
        if (!wanted || wanted.name === skill) break;
        asked = Date.now();
        decision = await decide({
          ...record,
          skill: { name: wanted.name, text: wanted.body, dialogue: [] },
        });
        calls.push({ job: 'core', model: using.name, ok: true, durationMs: Date.now() - asked });
        skill = wanted.name;
      }
      if (fixed) {
        // Its shape is fixed: the model's words are used, and nothing else of its answer.
        const reply = fixed.speak(decision.reply, decision);
        turn = {
          action: fixed.action,
          understood: decision.understood,
          reply,
          model: using.name,
          ok: true,
        };
        await recordTurn(
          threadId,
          trigger,
          entry,
          turn,
          { spoken: reply, calls, startedAt, skill },
          actor,
        );
        // The question comes after its message is in the conversation.
        await fixed.after(decision, actor);
        await threadService.announce(threadId);
        return;
      }
      if (decision.endSkill) skill = null;
      await keepBrief(thread, briefId, decision, entry, actor);
      const done = await carryOut(thread, decision.steps ?? [], items, skills, entry);
      launch = done.launch;
      // A plan laid out, or the thread's plan changed: Mycroft runs it from
      // here, and what was changed is said after the core's own words.
      for (const planned of [
        decision.plan
          ? await corePlanService.set(
              thread,
              await knownSteps(decision.plan.steps, skills),
              line || null,
            )
          : null,
        decision.amendPlan
          ? await corePlanService.amend(thread, {
              cancel: decision.amendPlan.cancel,
              add: await knownSteps(decision.amendPlan.add, skills),
            })
          : null,
      ]) {
        if (!planned) continue;
        done.notes.push(...planned.said);
        launch.push(...planned.launch);
      }
      // The operator's word on merging: only ever from their own line, and
      // not when the line picks the handover's first choice, which merges.
      // A line that asks for a merge and for more work answers the handover
      // with "change something": the merge is still carried out (thread 300,
      // 2026-12-30: "merge it and run the import on Test" merged nothing).
      const picksMerge =
        ask?.about === 'handover' &&
        decision.answer !== undefined &&
        'choice' in decision.answer &&
        decision.answer.choice === 1;
      const merging = Boolean(
        decision.merge && decision.merge !== 'ask' && trigger === 'line' && mergeGo,
      );
      if (decision.merge && trigger === 'line' && mergeGo && !picksMerge)
        done.notes.push(
          await mergeGo(thread, { how: decision.merge, pr: decision.mergePr ?? null }, actor),
        );
      const n0 = ask && decision.answer && 'choice' in decision.answer ? decision.answer.choice : 0;
      if (ask?.about === 'plan' && decision.answer && !ask.choices[n0 - 1]) {
        // The plan's question takes one of its three choices and no words of
        // its own: anything else was read as a line, and the question stays.
        done.notes.push('My question about the plan is still open: pick one of its choices.');
      } else if (ask && decision.answer) {
        // The line answers the open question: a choice, or something else wanted.
        const n = 'choice' in decision.answer ? decision.answer.choice : null;
        const took =
          n !== null && ask.choices[n - 1]
            ? await takeAnswer(thread, ask, { option: n }, actor)
            : await takeAnswer(
                thread,
                ask,
                {
                  text: line,
                  change: 'change' in decision.answer ? decision.answer.change : line,
                },
                actor,
              );
        // The handover's "change something" says nothing was merged: untrue
        // of a line whose merge was carried out just above.
        done.notes.push(
          merging && !picksMerge ? took.text.replace(/^Nothing was merged\. /, '') : took.text,
        );
        launch.push(...took.launch);
      } else if (ask?.about === 'handover' && launch.length > 0) {
        // The thread was handed over and the line started more work instead
        // of picking a choice: that is "change something", said in the thread.
        await operatorQuestionService.update(
          ask.row.id,
          {
            status: 'answered',
            answer: line || null,
            answeredAt: new Date(),
            outcome: 'More work was started; it is handed over again when that is delivered.',
          },
          actor,
        );
      } else if (ask?.item != null) {
        // The piece the question was about was restarted or stopped by this
        // turn's own steps: the question is settled by the line.
        const now = await workItemService.findById(ask.item);
        if (now && now.state !== 'needs_operator')
          await operatorQuestionService.update(
            ask.row.id,
            {
              status: 'answered',
              answer: line || null,
              answeredAt: new Date(),
              outcome: 'Settled in the thread.',
            },
            actor,
          );
      }
      // Work asked for in the same line as a merge starts once the merge is
      // made: started before it, it finds the code it needs not yet merged.
      if (merging) {
        if (launch.length > 0) await workService.afterMerge(thread.id, launch);
        const held = await workService.heldForMerge(thread.id);
        if (held.length > 0)
          done.notes.push(
            `${held.map((t) => `"${t}"`).join(', ')} ${held.length === 1 ? 'waits' : 'wait'} for that merge and ${held.length === 1 ? 'starts' : 'start'} once it is made, with nothing more needed from you.`,
          );
      }
      // Asked once the turn's words are on record (below): message, then question.
      if (asking) {
        const put = decision.ask ?? null;
        afterRecord = () => raiseAsk(thread, asking, put, actor);
      }
      // A worker's message, taken as its piece's result or as the question it
      // stopped on. The turn is itself the telling of it, by the same rule a
      // result handed in is told by (telling.ts).
      let unsaid = message !== undefined && decision.quiet === true;
      let aside = '';
      if (message && decision.takeAs) {
        const news = await takeMessageAs(message, decision.takeAs);
        if (!news) {
          // It came to rest some other way while the message was read (its
          // worker handed its result in after all): nothing is taken twice.
          unsaid = true;
          aside =
            ' The piece had already come to rest when I read its message, so the message changed nothing.';
        } else {
          toldOf = news.item.id;
          const put = decision.ask ?? null;
          if (news.item.state === 'needs_operator')
            afterRecord = () => raiseAsk(thread, news.item, put, actor);
          unsaid = news.item.state === 'done' && (await tellingOf(news)).do === 'quiet';
        }
      }
      const reply = [decision.reply, ...done.notes].join('\n\n');
      // Kept on record and not shown, unless the turn did something the
      // operator must read: started work, or said that a step was not done.
      quiet = unsaid && launch.length === 0 && done.notes.length === 0;
      turn = {
        action: decision.action,
        understood: quiet ? `${decision.understood} ${reply}${aside}` : decision.understood,
        reply: quiet ? '' : reply,
        model: using.name,
        ok: true,
      };
      // To a line: what it took the line to mean first, so a misreading shows
      // at once. With nothing typed there is nothing to have misread.
      spoken = quiet ? '' : trigger === 'line' ? `${decision.understood}\n\n${reply}` : reply;
    } catch (error) {
      console.error('core could not take its turn', threadId, trigger, error);
      calls = [
        ...calls,
        { job: 'core', model: using.name, ok: false, durationMs: Date.now() - asked },
      ];
      // What happened is still told, as it was handed over, when it could not
      // be put in the core's own words: a result must not go unseen. A piece
      // that needs the operator still asks them, in its worker's words.
      if (asking) afterRecord = () => raiseAsk(thread, asking, null, actor);
      // A turn whose shape is fixed is still made, in code's own words.
      if (fixed) afterRecord = () => fixed.after(null, actor);
      const reply = fixed
        ? fixed.speak(null, null)
        : happened === undefined
          ? FAILED_REPLY
          : happened;
      turn = {
        action: fixed ? fixed.action : 'failed',
        understood: '',
        reply,
        model: using.name,
        ok: false,
      };
      spoken = reply;
    }
  }

  await recordTurn(
    threadId,
    trigger,
    entry,
    turn,
    { spoken, calls, startedAt, skill, quiet },
    actor,
  );
  if (toldOf !== null) {
    await workService.dealtWith(toldOf);
    itemsInHand.delete(toldOf);
  }
  if (afterRecord) {
    await afterRecord().catch((e) => console.error('core could not raise a question', threadId, e));
    await threadService.announce(threadId);
  }
  // Workers are started once the answer is on record, so the operator never
  // waits on a start to read what was understood.
  for (const id of launch) void workService.launch(id);
}

// What is in hand in this process, so the check that picks up what a restart
// left unanswered (recover) never takes up something a turn is already on:
// lines being read, and pieces whose result is being dealt with.
const linesInHand = new Set<number>();
const itemsInHand = new Set<number>();

// Whether a thread is handed over as it now stands (deliver.service.ts
// registers itself): the handover then says what was made, and the last
// piece's own "that is done" is not written beside it.
let handsOver: ((thread: ThreadRow) => Promise<boolean>) | null = null;
/** The operator's word on merging, carried out; what was done, in words (deliver.service.ts). */
type MergeGo = (
  thread: ThreadRow,
  go: { how: CoreMerge; pr: number | null },
  actor: Actor,
) => Promise<string>;
let mergeGo: MergeGo | null = null;

const UNDER_WAY = new Set(['waiting', 'working', 'held', 'needs_operator']);

/**
 * What is said of a piece that came to rest, by the rule (telling.ts): told
 * now, told as the last of its plan or line with every piece of it, or not
 * told yet. The facts are read from the record.
 */
async function tellingOf(
  news: WorkNews,
): Promise<{ do: 'tell' | 'quiet'; happened: string; why: string }> {
  const item = news.item;
  const order = readOrder(item.order);
  const thread = await threadService.findById(item.thread_id);
  let others = 0;
  let pieces: GroupPiece[] = [{ title: item.title, state: item.state, result: null }];
  let what: 'plan' | 'line' = 'line';
  let planAsks = false;
  if (item.planStep_id !== null) {
    what = 'plan';
    const step = await planStepService.findById(item.planStep_id);
    const plan = step ? await planService.findById(step.plan_id) : undefined;
    const steps = plan ? await planStepService.findForPlan(plan.id) : [];
    const rest = steps.filter((s) => s.id !== item.planStep_id && s.state !== 'cancelled');
    others = rest.filter((s) => ['waiting', 'started', 'held'].includes(s.state)).length;
    pieces = steps
      .filter((s) => s.state !== 'cancelled')
      .map((s) => ({ title: s.title, state: s.state, result: s.result }));
    // A step that failed stops its plan: the plan's own question tells of it.
    planAsks = item.state === 'problem' && plan?.status === 'running';
  } else if (order.line !== undefined) {
    const same = (await workItemService.findForThread(item.thread_id)).filter(
      (i) => i.state !== 'set_aside' && readOrder(i.order).line === order.line,
    );
    others = same.filter(
      (i) => i.id !== item.id && (UNDER_WAY.has(i.state) || workService.isStarting(i.id)),
    ).length;
    pieces = [];
    for (const i of same) {
      const packet =
        i.packet_id === null ? undefined : await resultPacketService.findById(i.packet_id);
      pieces.push({ title: i.title, state: i.state, result: packet?.summary ?? i.note });
    }
  }
  const findings = order.tell === true || (item.planStep_id === null && news.findings === true);
  const last = item.state === 'done' && others === 0 && !findings && !order.fix;
  const how = planAsks
    ? 'quiet'
    : telling({
        state: item.state,
        findings,
        fix: order.fix === true,
        others,
        group: pieces.length,
        // Asked only when it decides something: the last piece of its plan or line.
        handover: last && thread && handsOver ? await handsOver(thread) : false,
      });
  if (how === 'quiet')
    return {
      do: 'quiet',
      happened: news.told,
      why: planAsks
        ? 'its plan asks the operator about it'
        : order.fix
          ? 'a fix on the way to delivery'
          : others > 0
            ? `${others} more of its ${what} still to finish`
            : 'the thread is handed over, which says what was made',
    };
  return {
    do: 'tell',
    happened: how === 'tell_group' ? `${groupHappened(what, pieces)}\n\n${news.told}` : news.told,
    why: how,
  };
}

/**
 * Deal with something that happened to a piece of the thread's work: by the
 * rule the operator is told of it, as a turn of the core's own, or nothing is
 * said yet. Either way the piece is marked as dealt with, so a restart never
 * leaves a result untold and never tells one twice.
 */
async function dealWith(
  trigger: CoreTurnTrigger,
  news: WorkNews,
  /** The caller already marked the piece as in hand (a packet being taken in). */
  held = false,
): Promise<void> {
  const item = news.item;
  if (!held && itemsInHand.has(item.id)) return;
  itemsInHand.add(item.id);
  try {
    const how = await tellingOf(news);
    if (how.do === 'tell')
      await coreService.turn(
        item.thread_id,
        trigger,
        null,
        undefined,
        how.happened,
        // It stopped on something only the operator can settle: the turn asks them.
        item.state === 'needs_operator' ? item.id : undefined,
      );
    else console.log(`core: nothing said of work item ${item.id} ("${item.title}"): ${how.why}`);
    await workService.dealtWith(item.id);
  } catch (error) {
    console.error('core could not deal with a piece of work', item.id, error);
  } finally {
    itemsInHand.delete(item.id);
  }
}

/** Tell the operator of something that happened to the thread's work, as a turn of its own. */
function tell(trigger: CoreTurnTrigger, news: WorkNews): void {
  void dealWith(trigger, news);
}

// Steps of plans a question is being put about right now, in this process.
const stepsAsking = new Set<number>();

/**
 * A step of the thread's plan failed or was set aside (plan.service.ts finds
 * it at every pass): the plan cannot go on by itself, so the operator is told
 * and asked, once, with three fixed choices, the question in the core's own
 * words. What remembers it was asked is the question, which names the step
 * and the piece that did it: the same failure is never asked about twice.
 */
function askAboutStep(trouble: StepTrouble): void {
  const { step, piece, waiting } = trouble;
  if (stepsAsking.has(step.id)) return;
  stepsAsking.add(step.id);
  const about = (o: QuestionOption) =>
    o.action?.do === 'core_choice' && o.action.about === 'plan' ? o.action : null;
  const fresh = async (): Promise<boolean> => {
    if (!(await corePlanService.stillTroubled(step.id))) return false;
    const asked = await operatorQuestionService.findForThreads([trouble.thread_id]);
    // One question about the plan at a time, and never the same failure twice.
    return !asked.some((q) =>
      (q.options as QuestionOption[]).some((o) => {
        const a = about(o);
        return (
          a !== null &&
          (q.status === 'open' || (a.step === step.id && a.work === (piece?.id ?? null)))
        );
      }),
    );
  };
  const facts = {
    key: step.key,
    title: step.title,
    state: step.state,
    dependsOn: (step.dependsOn as string[] | null) ?? [],
  };
  const blocked = waiting.map((w) => ({
    key: w.key,
    title: w.title,
    state: w.state,
    dependsOn: (w.dependsOn as string[] | null) ?? [],
  }));
  const fixed: FixedTurn = {
    action: 'ask',
    still: fresh,
    speak: (reply) =>
      reply ??
      `The step "${step.title}" of the plan ${step.state === 'failed' ? 'failed' : 'was set aside'}${piece?.note ? `: ${piece.note}` : '.'}`,
    after: async (decision, actor) => {
      await operatorQuestionService.create(
        {
          session_id: null,
          thread_id: trouble.thread_id,
          question: decision?.ask?.question ?? planTroubleQuestion(facts, blocked),
          options: PLAN_CHOICES.map((c) => ({
            label: c.label,
            detail: c.detail,
            action: {
              do: 'core_choice',
              about: 'plan',
              choice: c.choice,
              thread_id: trouble.thread_id,
              step: step.id,
              work: piece?.id ?? null,
            },
          })),
          recommended: null,
          blocking: false,
          status: 'open',
          answer: null,
          answeredAt: null,
          outcome: null,
        },
        actor,
      );
      if (piece) await workService.dealtWith(piece.id);
    },
  };
  void (async () => {
    if (!(await fresh())) return;
    const news = piece ? await workService.newsOf(piece) : null;
    await coreService.turn(
      trouble.thread_id,
      'plan',
      null,
      undefined,
      planTroubleHappened(facts, news?.told ?? piece?.note ?? step.result, blocked),
      undefined,
      fixed,
    );
  })()
    .catch((error) => console.error('core could not ask about a plan step', step.id, error))
    .finally(() => stepsAsking.delete(step.id));
}
corePlanService.onStepTrouble(askAboutStep);

async function answered(
  threadId: number,
  actor: Actor,
  work: () => Promise<{ text: string; launch: number[] }>,
): Promise<string> {
  if (answering.has(threadId)) {
    const done = await work();
    started.set(threadId, [...(started.get(threadId) ?? []), ...done.launch]);
    return done.text;
  }
  let said = '';
  await inTurn(threadId, async () => {
    const startedAt = Date.now();
    const done = await work();
    said = done.text;
    const [last] = await coreTurnService.latestForThread(threadId, 1);
    await recordTurn(
      threadId,
      'answer',
      null,
      {
        action: 'take_answer',
        understood: 'You answered my question by picking one of its choices.',
        reply: said,
        model: 'code',
        ok: true,
      },
      { spoken: said, calls: [], startedAt, skill: last?.skill ?? null },
      actor,
    );
    for (const id of done.launch) void workService.launch(id);
  });
  return said;
}

export const coreService = {
  /** A thread's brief, what changed it, and its work items, for the console. */
  async view(threadId: number): Promise<ThreadCoreView> {
    const brief = await threadBriefService.findForThread(threadId);
    const [amendments, items, [plan], deliveries] = await Promise.all([
      brief ? briefAmendmentService.findForBrief(brief.id) : [],
      workItemService.findForThread(threadId),
      planService.findLatestForThreads([threadId]),
      deliveryService.findForThread(threadId) as Promise<DeliveryRow[]>,
    ]);
    const steps = plan ? await planStepService.findForPlan(plan.id) : [];
    return {
      steps: steps.map((s) => ({ plan_id: s.plan_id, key: s.key, ask: s.ask, result: s.result })),
      brief: brief ? { id: brief.id, summary: brief.summary, wants: brief.wants } : null,
      amendments: amendments.map((a) => ({ id: a.id, text: a.text })),
      items: items.map((i) => ({
        id: i.id,
        title: i.title,
        state: i.state,
        replaces_id: i.replaces_id,
        work_thread_id: i.workThread_id,
        note: i.note,
        finished_at: i.finishedAt ? new Date(i.finishedAt).toISOString() : null,
      })),
      deliveries: deliveries.map((d) => ({
        id: d.id,
        repo: d.repo,
        stage: d.stage,
        line: deliveryWords(d),
        prNumber: d.prNumber,
        prUrl: d.prUrl,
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
    /** The work item that stopped on something only the operator can settle. */
    asksAbout?: number,
    /** A turn whose shape code fixes, which the model only puts in words. */
    fixed?: FixedTurn,
    /** The line is read a second time: a restart cut its first reading short. */
    again = false,
    /** The worker's message the turn reads, when that is what happened. */
    message?: MessageAbout,
  ): Promise<void> {
    return inTurn(threadId, () =>
      runTurn(threadId, trigger, entry, happened, asksAbout, fixed, again, message),
    );
  },

  /**
   * Put on record, as a turn in its place among the thread's turns, something
   * Mycroft dealt with in code that needs nothing of the operator: nothing is
   * said in the thread, and the record says what was done and why.
   */
  note(
    threadId: number,
    trigger: CoreTurnTrigger,
    turn: { action: string; understood: string },
  ): Promise<void> {
    return inTurn(threadId, async () => {
      const startedAt = Date.now();
      const [last] = await coreTurnService.latestForThread(threadId, 1);
      await recordTurn(
        threadId,
        trigger,
        null,
        { ...turn, reply: '', model: 'code', ok: true },
        { spoken: '', calls: [], startedAt, skill: last?.skill ?? null, quiet: true },
        await systemActor(),
      );
    });
  },

  /**
   * Say something in a thread in code's own words, with no model call, as a
   * turn in its place among the thread's turns: a step Mycroft's machinery
   * took that the operator should hear of (finished work pushed and its pull
   * request opened, work sent back to be fixed).
   */
  say(
    threadId: number,
    trigger: CoreTurnTrigger,
    turn: { action: string; understood: string; reply: string },
  ): Promise<void> {
    return inTurn(threadId, async () => {
      const startedAt = Date.now();
      const [last] = await coreTurnService.latestForThread(threadId, 1);
      await recordTurn(
        threadId,
        trigger,
        null,
        { ...turn, model: 'code', ok: true },
        { spoken: turn.reply, calls: [], startedAt, skill: last?.skill ?? null },
        await systemActor(),
      );
    });
  },

  /**
   * Carry out the answer to one of the core's own questions, and say in the
   * thread what was done. Inside a turn that is itself answering (a number
   * or words typed in the thread) it is part of that turn. Picked in the
   * yellow box, it is a turn of its own, in its place among the thread's turns.
   */
  answered,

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
      // A step of a plan that failed is told of by the plan's own question.
      if ((await tellingOf(news)).do === 'tell')
        await runTurn(item.thread_id, 'stalled', null, news.told);
      await workService.dealtWith(item.id);
    });
    return came;
  },

  /** How the operator's word on merging is carried out (deliver.service.ts). */
  onMerge(carry: MergeGo): void {
    mergeGo = carry;
  },

  /** Be told whether a thread is handed over as it now stands (deliver.service.ts). */
  onHandsOver(asks: (thread: ThreadRow) => Promise<boolean>): void {
    handsOver = asks;
  },

  /**
   * The operator's choice on a step of the plan that failed or was set
   * aside, carried out, and said in the thread.
   */
  planChoice(
    threadId: number,
    stepId: number | undefined,
    choice: PlanChoice,
    actor: Actor,
  ): Promise<string> {
    return answered(threadId, actor, async () => {
      const thread = await threadService.findById(threadId);
      if (!thread || stepId === undefined)
        return { text: 'That step is no longer there, so nothing was done.', launch: [] };
      return corePlanService.settleStep(thread, stepId, choice);
    });
  },

  /**
   * Pick up what a restart left with no turn of the core, from the record
   * alone (the turn queues and what is in hand live in this process, and go
   * with it). Run at boot and by the stalled check:
   *
   * - a closing packet a worker filed that its piece never took in is taken
   *   in now, as if it had just arrived;
   * - a piece that came to rest and was never dealt with (`toldAt` is empty)
   *   is dealt with: told, or by rule not told yet;
   * - a line the operator typed that has no turn is read now;
   * - a message a worker sent to Mycroft that was stored and never dealt with
   *   (it arrived as the server went down) is dealt with now, before the
   *   rest: taken as its piece's result, it settles a piece that would
   *   otherwise be found with no worker and started again.
   *
   * Whatever a turn of this process is already on is left to it.
   */
  async recover(): Promise<{ packets: number; pieces: number; lines: number; messages: number }> {
    const came = { packets: 0, pieces: 0, lines: 0, messages: 0 };
    came.messages = await bridgeService.retellMycroft().catch((error) => {
      console.error('core could not pick up messages left unread', error);
      return 0;
    });
    for (const thread of await threadService.findOpenCore()) {
      for (const item of await workItemService.findForThread(thread.id)) {
        if (itemsInHand.has(item.id) || workService.isStarting(item.id)) continue;
        const stranded = await workService.strandedPacket(item);
        if (stranded) {
          const news = await workService.packet(
            { id: stranded.session_id ?? item.session_id ?? 0, thread_id: item.workThread_id },
            stranded,
          );
          if (!news) continue;
          came.packets += 1;
          if (item.planStep_id !== null)
            await corePlanService.advance(thread.id).catch(() => undefined);
          tell('packet', news);
          continue;
        }
        if (item.toldAt !== null || item.finishedAt === null) continue;
        const news = await workService.newsOf(item);
        if (!news) continue;
        came.pieces += 1;
        tell(item.packet_id === null ? 'stalled' : 'packet', news);
      }
      for (const entry of await threadEntryService.findUnansweredPrompts([thread.id])) {
        if (linesInHand.has(entry.id) || (await coreTurnService.existsForEntry(entry.id))) continue;
        came.lines += 1;
        // Its first reading may have been cut short after it changed the
        // record: the model is told so, and does only what is still missing.
        void heard(thread.id, entry, undefined, true);
      }
    }
    return came;
  },
};

/** Read a line the operator typed: it counts as in hand until its turn is on record. */
function heard(
  threadId: number,
  entry: ThreadEntryRow,
  actor?: Actor,
  again = false,
): Promise<void> {
  linesInHand.add(entry.id);
  return coreService
    .turn(threadId, 'line', entry, actor, undefined, undefined, undefined, again)
    .catch((error) => console.error('core turn failed', threadId, error))
    .finally(() => linesInHand.delete(entry.id));
}

// Lines typed in a thread the core speaks for come here (threads.service's say()).
onCoreLine((thread, entry, actor) => heard(thread.id, entry, actor));
// /go in a thread starts the pieces of its work that a limit is holding.
onGo((thread) => workService.go(thread.id));

// A worker's packet (threads/packets.service.ts): recorded on its item, and
// the operator is told what came of it. Not waited on: the worker's own call
// is answered at once.
onWorkPacket(async (session, packet) => {
  // In hand from before its record changes, so the check that picks up
  // results nothing dealt with (recover) never takes this one up as well.
  const piece =
    session.thread_id === null || packet.kind === 'progress'
      ? undefined
      : await workItemService.findForWorkThread(session.thread_id);
  if (piece) itemsInHand.add(piece.id);
  let news: WorkNews | null = null;
  try {
    news = await workService.packet(session, packet);
    // Its step of the thread's plan follows it, and the steps that waited on it
    // are started, before the core speaks: the record it reads is then current.
    if (news && news.item.planStep_id !== null)
      await corePlanService.advance(news.item.thread_id).catch(() => undefined);
  } finally {
    if (piece && !news) itemsInHand.delete(piece.id);
  }
  if (news) void dealWith('packet', news, piece !== undefined);
});

// One message of a piece's worker at a time, in the order they came: the
// second of two sent together reads a record the first has already changed.
// Keyed by the piece's own thread, which is where its worker is filed.
const messageQueues = new Map<number, Promise<void>>();

// How long a worker's turn end waits for a message of its own that is still
// being dealt with. Not a measure of anything: it only has to stay under the
// 110 seconds a session's Stop hook waits for Mycroft's answer (the plugin's
// hooks.json), and the core's own model call gives up before that (model.ts).
const MESSAGE_WAIT_MS = 100_000;

/** How a piece's work stands in each repo of the thread it touches. */
async function repoWorkOf(thread: ThreadRow, item: WorkItemRow): Promise<MessageRepo[]> {
  const touched = workService.touches(item, await workService.reposOf(thread));
  const out: MessageRepo[] = [];
  for (const w of await threadWorktreeService.findForThread(thread.id)) {
    if (!touched.includes(w.name) || w.landedAt !== null || !existsSync(w.tree)) continue;
    const delivery = (await deliveryService.findForBranch(thread.id, w.branch, w.tree)) as
      | DeliveryRow
      | undefined;
    out.push({
      repo: w.name,
      branch: w.branch,
      ahead: Number(await git(w.tree, 'rev-list', '--count', `${w.baseSha}..HEAD`)) || 0,
      uncommitted: ((await git(w.tree, 'status', '--porcelain')) ?? '').split('\n').filter(Boolean)
        .length,
      delivery: delivery ? deliveryWords(delivery) : null,
    });
  }
  return out;
}

/**
 * A worker sent Mycroft a message (send_message to "mycroft") while doing its
 * piece. It is never left unread: the plain cases are settled in code and put
 * on record as a turn with nothing said (message.ts says which); anything
 * else is read by a turn of the core, one model call for one message.
 */
async function workerSaid(
  session: { id: number; thread_id: number | null },
  message: { id: number; text: string },
): Promise<void> {
  if (session.thread_id === null) return;
  const item = await workItemService.findForWorkThread(session.thread_id);
  const thread = item ? await threadService.findById(item.thread_id) : undefined;
  if (!item || !thread?.core || thread.closedAt) return;
  const workers = (await agentSessionService.findForThreads([session.thread_id])).map((s) => s.id);
  const key = messageKey(message.text);
  const facts: MessageFacts = {
    text: message.text,
    item: { id: item.id, title: item.title, state: item.state, hasResult: item.packet_id !== null },
    // The same words, sent earlier for this piece.
    duplicate: (await busMessageService.findOfKindFrom(workers, 'message')).some(
      (m) => m.id < message.id && messageKey(m.body) === key,
    ),
    repos: await repoWorkOf(thread, item),
  };
  let step = messageStep(facts);
  const about: MessageAbout = { item: item.id, session, text: message.text };
  if (step.do === 'ask_core') {
    await coreService.turn(
      thread.id,
      'message',
      null,
      undefined,
      messageHappened(facts),
      undefined,
      undefined,
      false,
      about,
    );
    return;
  }
  // Settled in code. The record of it comes first, in its place among the
  // thread's turns; what the piece came to is then told as any result is.
  const news = step.do === 'take_result' ? await takeMessageAs(about, 'result') : null;
  if (step.do === 'take_result' && !news) {
    // It came to rest some other way in that moment: nothing is taken twice.
    const now = await workItemService.findById(item.id);
    facts.item.state = now?.state ?? facts.item.state;
    step = { do: 'nothing', why: 'at_rest' };
  }
  void coreService
    .note(thread.id, 'message', {
      action: step.do === 'take_result' ? 'take_message' : 'nothing',
      understood: quietUnderstood(facts, step),
    })
    .catch((error) => console.error('core could not record a message', message.id, error));
  if (news) void dealWith('message', news, true);
}

bridgeService.onToldMycroft((session, message) => {
  const key = session.thread_id ?? 0;
  const next = (messageQueues.get(key) ?? Promise.resolve())
    .catch(() => undefined)
    .then(() => workerSaid(session, message));
  messageQueues.set(key, next);
  void next
    .catch(() => undefined)
    .finally(() => {
      if (messageQueues.get(key) === next) messageQueues.delete(key);
    });
  return next;
});

// A worker's turn ended (bridge.service.ts): one that handed nothing back is
// told once to do so, and is a problem the second time.
bridgeService.onWorkTurnEnded(async (session, said) => {
  // A message it sent is still being dealt with: that may settle its piece
  // (taken as its result), so the turn's end is judged once it has been. A
  // worker whose turn has ended cannot be reached again, so this is the one
  // moment to decide whether it is told to hand its work back.
  const pending = session.thread_id === null ? undefined : messageQueues.get(session.thread_id);
  if (pending) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      pending.catch(() => undefined),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, MESSAGE_WAIT_MS);
      }),
    ]);
    clearTimeout(timer);
  }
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

// A choice picked in the yellow box, on a question the core asked about a
// piece of work: the piece is carried on as the choice says. Inside a turn
// that is itself answering (a number typed in the thread) it is part of that
// turn. Picked in the box, it is a turn of its own, in its place among the
// thread's turns, so the operator is told in the thread what was done.
onQuestionAction('continue_work', async (action, typed, actor) => {
  const item = await workItemService.findById(action.item);
  if (!item) return 'That piece of work is no longer there, so nothing was started.';
  const change =
    action.change === undefined
      ? undefined
      : typed
        ? `${action.change}\n\nThe operator added: ${typed}`
        : action.change;
  return answered(item.thread_id, actor, () => continueWork(item.id, change));
});

// Words typed into the yellow box in answer to such a question: read by the
// core as a line of the thread, which decides whether they pick a choice, ask
// for something else, or ask something back (the question then stays open).
// Never taken blindly as the answer.
onCoreAskTyped(async (row, text, actor) => {
  if (row.thread_id === null || answering.has(row.thread_id)) return null;
  const said = await threadsService.say({ text, thread_id: row.thread_id }, actor);
  return { ok: said.did !== 'error', message: said.message };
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
