import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { createSystemActor, type Actor } from '@hodor/core';
import type { Delivery as DeliveryRow } from '@app/shared/delivery/delivery.schemas.js';
import type { QuestionOption } from '@app/shared/operatorQuestion/question.js';
import type { PacketDetails } from '@app/shared/resultPacket/resultPacket.schemas.js';
import type { Thread as ThreadRow } from '@app/shared/thread/thread.schemas.js';
import { authService } from '../auth/auth.service.js';
import { briefAmendmentService } from '../briefAmendment/briefAmendment.service.js';
import { coreTurnService } from '../coreTurn/coreTurn.service.js';
import { deliveryService } from '../delivery/delivery.service.js';
import { operatorQuestionService } from '../operatorQuestion/operatorQuestion.service.js';
import { projectFolderService } from '../projectFolder/projectFolder.service.js';
import { onQuestionAction } from '../questions/questions.service.js';
import { resultPacketService } from '../resultPacket/resultPacket.service.js';
import { threadService } from '../thread/thread.service.js';
import { threadBriefService } from '../threadBrief/threadBrief.service.js';
import { deliveryGateService, onCoreGate, onCoreRelease } from '../threads/delivery.service.js';
import type { SendBack } from '../threads/doneGate.js';
import { mergeRelayService } from '../threads/mergeRelay.service.js';
import { outputsService } from '../threads/outputs.service.js';
import { packetText } from '../threads/packets.js';
import { git, reposRoot, repoTrees, threadFolder } from '../threads/workspace.js';
import { threadWorktreeService } from '../threadWorktree/threadWorktree.service.js';
import { workItemService } from '../workItem/workItem.service.js';
import { coreService, type FixedTurn } from './core.service.js';
import {
  atRest,
  carryHandover,
  deliveredText,
  fixOrder,
  type FoundRepo,
  canMerge,
  handoverChoices,
  type HandoverChoice,
  type HandoverContent,
  handoverDue,
  type HandoverFacts,
  handoverHappened,
  handoverQuestion,
  handoverSignature,
  handoverText,
  inMotion,
  isMergeGo,
  isSettled,
  localText,
  MERGE_GO_ALWAYS,
  mergeGoOf,
  mergeWaitingText,
  onceGo,
  openedText,
  readyToMerge,
  spentGo,
  type RestItem,
  sentBackText,
  STUCK_CHOICES,
  stuckHappened,
  strayRepos,
  strayText,
  stuckQuestion,
  unrecordedTrees,
  type WantStep,
  wholeWant,
} from './delivery.js';
import { planService } from '../plan/plan.service.js';
import { planStepService } from '../planStep/planStep.service.js';
import { corePlanService } from './plan.service.js';
import { readOrder } from './order.js';
import { undeliveredRepos } from './stalled.js';
import { restedUnspoken } from './telling.js';
import { workService } from './work.service.js';

// Delivery through the core, and the handover ("ready for you"), for a thread
// Mycroft's core speaks for. The rules are delivery.ts; the gate is the one
// every thread's work goes through (threads/delivery.service.ts), which this
// file registers with, so the gate never imports the core.
//
// - When a piece of work comes to rest, every repo in the thread's folder is
//   put on record and the gate looks at the thread: each repo it changed is
//   pushed, given its pull request, checked and reviewed, one delivery for
//   each repo. A repo is taken once no piece that touches that repo is still
//   to do, whatever is going on in the thread's other repos.
// - A repo in the folder that Mycroft did not provide (a worker cloned it)
//   cannot be delivered from: the operator is told so, once.
// - Where the gate would send work back to a session, a fresh piece of work
//   is started with the failure in its order ("Fix: checks failing on …").
// - Where the gate cannot move the work by itself, the core asks the
//   operator once, in the thread, with three fixed choices.
// - When every piece is done and every delivery is settled, the core hands
//   the thread over in one message and asks what next: merge it, change
//   something, or not now.
//
// The core says what the operator hears of all this, as turns of its own.

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  if (!system) system = createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

/**
 * Whether a repo's folder is as it was at `since`: nothing uncommitted, and
 * its last commit made before then. False when either cannot be read.
 */
async function unchangedSince(tree: string, since: Date): Promise<boolean> {
  const status = await git(tree, 'status', '--porcelain');
  if (status === null || status !== '') return false;
  const committed = Number(await git(tree, 'log', '-1', '--format=%ct'));
  return Number.isFinite(committed) && committed > 0 && committed * 1000 <= since.getTime();
}

/**
 * The thread's pieces of work, as far as the gate asks, each with the repos
 * it touches. A step of the thread's plan that has no piece yet is work
 * still to come at its repos, and counts as a piece waiting to start.
 */
async function restItems(thread: ThreadRow): Promise<RestItem[]> {
  const repos = await workService.reposOf(thread);
  const trees = await repoTrees(thread.id);
  const items: RestItem[] = [];
  for (const i of await workItemService.findForThread(thread.id)) {
    const touches = workService.touches(i, repos);
    const item: RestItem = {
      state: i.state,
      repos: touches,
      starting: workService.isStarting(i.id),
      finishedAt: i.finishedAt,
      ...(readOrder(i.order).afterMerge ? { afterMerge: true } : {}),
    };
    // A piece that failed or was stopped: which of its repos it left as it found them.
    // One that was started again is not read: its start time is its last start,
    // and an earlier attempt may have committed before it.
    if (i.finishedAt !== null && i.state !== 'done' && i.startedAt !== null && i.restarts === 0) {
      const untouched: string[] = [];
      for (const tree of trees)
        if (touches.includes(basename(tree)) && (await unchangedSince(tree, i.startedAt)))
          untouched.push(basename(tree));
      item.untouched = untouched;
    }
    items.push(item);
  }
  for (const step of await corePlanService.pending(thread.id))
    items.push({ state: 'waiting', repos: step.repos ?? repos, starting: false, finishedAt: null });
  return items;
}

/** The folders in a thread's folder, and one level under them, that hold a git repo. */
async function reposFound(threadId: number): Promise<FoundRepo[]> {
  const top = threadFolder(threadId);
  const found: FoundRepo[] = [];
  const dirs = async (folder: string) =>
    (await readdir(folder, { withFileTypes: true }).catch(() => []))
      .filter((e) => e.isDirectory() && e.name !== 'node_modules' && e.name !== '.git')
      .map((e) => join(folder, e.name));
  for (const folder of await dirs(top)) {
    const here = existsSync(join(folder, '.git'));
    // Inside a repo nothing further is looked for: what is in it is its own.
    for (const path of here ? [folder] : await dirs(folder)) {
      if (!existsSync(join(path, '.git'))) continue;
      const common = await git(path, 'rev-parse', '--git-common-dir');
      found.push({ path, gitDir: common === null ? null : resolve(path, common) });
    }
  }
  return found;
}

// PLACEHOLDER, not measured: how many of a thread's latest turns are read to
// see whether a stray repo was already told of. Replace it with a query for
// the turn itself if threads come to have more turns than this.
const STRAY_TURNS = 500;

/**
 * Tell the operator of any repo in the thread's folder that Mycroft did not
 * provide (a worker cloned or made it): work there cannot be delivered. Said
 * once for each such repo; the thread's own record of turns is what
 * remembers it was said.
 */
async function tellStray(thread: ThreadRow): Promise<string[]> {
  const stray = strayRepos(await reposFound(thread.id), reposRoot());
  if (stray.length === 0) return stray;
  const told = (await coreTurnService.latestForThread(thread.id, STRAY_TURNS)).filter(
    (t) => t.action === 'stray_repo',
  );
  for (const path of stray) {
    if (told.some((t) => t.reply.includes(path))) continue;
    await coreService.say(thread.id, 'delivery', {
      action: 'stray_repo',
      understood: 'A piece of work made a repo of its own, which I cannot deliver from.',
      reply: strayText(path),
    });
  }
  return stray;
}

/**
 * Put on record every repo worktree in the thread's folder that is not yet:
 * the one its project brought in, and any a worker brought in or made since.
 * The gate reads only what is on record, so a repo left off it is never
 * delivered (delivery.ts, unrecordedTrees). A worktree of a repo Mycroft
 * knows no folder for cannot be put on record, and is said so in the log.
 */
const unknownTrees = new Set<string>();
async function noteTrees(thread: ThreadRow): Promise<void> {
  // A repo a worker made for itself is never put on record: the operator is
  // told of it instead, since nothing can deliver from it.
  const stray = await tellStray(thread);
  const missing = unrecordedTrees(
    (await repoTrees(thread.id)).filter((tree) => !stray.includes(tree)),
    await threadWorktreeService.findForThread(thread.id),
  );
  if (missing.length === 0) return;
  const folders = await projectFolderService.findAll();
  for (const tree of missing) {
    const hits = folders.filter((f) => basename(f.path) === basename(tree));
    const folder = hits.find((f) => f.project_id === thread.project_id) ?? hits[0];
    if (!folder) {
      // Said once for each such repo, not at every look.
      if (unknownTrees.has(tree)) continue;
      unknownTrees.add(tree);
      console.warn(
        `core: thread ${thread.id} has a repo at ${tree} that Mycroft knows no folder for; its work there is not delivered`,
      );
      continue;
    }
    unknownTrees.delete(tree);
    await mergeRelayService.note(thread.id, folder.id, tree, false).catch(() => undefined);
  }
}

/** Have the gate look at a thread. `finished`: a piece that works in its repos has just finished. */
async function look(thread: ThreadRow, how: 'finished' | 'again'): Promise<void> {
  await noteTrees(thread);
  if (how === 'finished') await deliveryGateService.look(thread);
  else if (!deliveryGateService.isLooking(thread.id)) await deliveryGateService.lookAgain(thread);
}

// Deliveries that came to delivered during the look now under way, by thread:
// said once the look is over, unless the thread is handed over instead.
const deliveredNow = new Map<number, DeliveryRow[]>();

type QuestionRow = Awaited<ReturnType<typeof operatorQuestionService.findOpenForThread>>[number];
const optionsOf = (q: { options: unknown }) => (q.options ?? []) as QuestionOption[];
// A question asked before the core's questions had an action of their own
// carries the older one, and is still known for what it is.
const isStuckAsk = (q: QuestionRow) =>
  q.session_id === null &&
  optionsOf(q).some(
    (o) =>
      (o.action?.do === 'core_choice' && o.action.about === 'delivery') ||
      (o.action?.do === 'settle_delivery' && o.action.core === true),
  );
const isHandoverAsk = (q: { session_id: number | null; options: unknown }) =>
  q.session_id === null &&
  optionsOf(q).some(
    (o) =>
      (o.action?.do === 'core_choice' && o.action.about === 'handover') ||
      (o.action?.do === 'release_batch' && o.action.core !== undefined),
  );

async function withdraw(q: QuestionRow, why: string, actor: Actor): Promise<void> {
  await operatorQuestionService.update(q.id, { status: 'withdrawn', outcome: why }, actor);
}

/** What the thread's handover would stand on now. */
async function handoverFacts(
  thread: ThreadRow,
): Promise<{ facts: HandoverFacts; deliveries: DeliveryRow[] }> {
  const [items, deliveries, questions, standing] = await Promise.all([
    workItemService.findForThread(thread.id),
    deliveryService.findForThread(thread.id) as Promise<DeliveryRow[]>,
    operatorQuestionService.findForThreads([thread.id]),
    deliveryGateService.standing(thread),
  ]);
  const last = questions.filter(isHandoverAsk).at(-1);
  const signature = optionsOf(last ?? { options: [] }).flatMap((o) =>
    (o.action?.do === 'core_choice' || o.action?.do === 'release_batch') && o.action.signature
      ? [o.action.signature]
      : [],
  )[0];
  const all = [
    ...items.map((i) => ({ id: i.id, state: i.state })),
    // A step of the plan with no piece yet is work still to come.
    ...(await corePlanService.pending(thread.id)).map((s) => ({ id: -s.id, state: 'waiting' })),
  ];
  // What the work made is read from the folder, and only when it decides
  // something: the thread touched no repo and every piece of it is at rest.
  const scratch =
    deliveries.length === 0 &&
    // A repo brought into the folder and never changed is not work in a repo.
    standing.every((s) => !s.undelivered && !s.delivery) &&
    all.some((i) => i.state === 'done') &&
    all.every((i) => i.state === 'done' || i.state === 'set_aside');
  const made = scratch ? await outputsService.forThread(thread.id) : null;
  return {
    deliveries,
    facts: {
      closed: thread.closedAt !== null,
      items: all,
      outputs: made ? made.items.length + made.pages.length : 0,
      deliveries,
      // A repo the operator said to leave as it is is settled, not waiting.
      undelivered: standing.filter((s) => s.undelivered && !(s.delivery && isSettled(s.delivery)))
        .length,
      questions: questions.filter((q) => q.status === 'open' && !isHandoverAsk(q)).length,
      last: signature ?? null,
    },
  };
}

/** What a handover is written from: the pieces' results, the deliveries, and what was made. */
async function handoverContent(
  thread: ThreadRow,
  deliveries: DeliveryRow[],
): Promise<HandoverContent> {
  const pieces: HandoverContent['pieces'] = [];
  for (const item of await workItemService.findForThread(thread.id)) {
    if (item.state !== 'done') continue;
    const packet =
      item.packet_id === null ? undefined : await resultPacketService.findById(item.packet_id);
    pieces.push({ title: item.title, result: packet?.summary ?? null });
  }
  const outputs = await outputsService.forThread(thread.id);
  return {
    title: thread.title,
    pieces,
    // Where the work knowingly differs from what was asked, as the review recorded it.
    adjustments: deliveries.flatMap((d) => d.reviewNotes?.adjustments ?? []),
    deliveries,
    pages: outputs.pages.map((p) => p.url),
    pictures: outputs.items.filter((i) => i.kind === 'image').map((i) => i.path),
    files: outputs.items.filter((i) => i.kind !== 'image').map((i) => i.path),
    more: outputs.more,
  };
}

/** Hand the thread over: one message, then one question with three choices. */
function handOver(thread: ThreadRow, content: HandoverContent, signature: string): void {
  const fixed: FixedTurn = {
    action: 'handover',
    // Its place among the thread's turns may come after a line that started more work.
    still: async () => {
      const now = await threadService.findById(thread.id);
      return now ? handoverDue((await handoverFacts(now)).facts) : false;
    },
    speak: (reply) => handoverText(content, reply),
    after: async (_decision, actor) => {
      // One question: an earlier handover's, still open, is taken back.
      for (const q of await operatorQuestionService.findOpenForThread(thread.id))
        if (isHandoverAsk(q)) await withdraw(q, 'Handed over again.', actor);
      await operatorQuestionService.create(
        {
          session_id: null,
          thread_id: thread.id,
          question: handoverQuestion(thread.title),
          // Merging is offered only when there is a pull request to merge.
          options: handoverChoices(canMerge(content.deliveries)).map((c) => ({
            label: c.label,
            detail: c.detail,
            action: {
              do: 'core_choice',
              about: 'handover',
              choice: c.core,
              thread_id: thread.id,
              signature,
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
    },
  };
  void coreService
    .turn(thread.id, 'handover', null, undefined, handoverHappened(content), undefined, fixed)
    .catch((error) => console.error('core could not hand a thread over', thread.id, error));
}

/**
 * After a look, or after the operator settled a delivery: a question about a
 * delivery that is no longer stuck is taken back; the thread is handed over
 * when it is ready; otherwise what was delivered just now is said.
 */
async function settleUp(thread: ThreadRow): Promise<void> {
  const actor = await systemActor();
  const now = await threadService.findById(thread.id);
  if (!now || now.closedAt) return;
  await mergeUnderGo(now, actor).catch((error) =>
    console.error('core could not merge on the go it holds', now.id, error),
  );
  const { facts, deliveries } = await handoverFacts(now);
  if (!deliveries.some((d) => d.stage === 'stuck' && !isSettled(d)))
    for (const q of await operatorQuestionService.findOpenForThread(now.id))
      if (isStuckAsk(q)) {
        await withdraw(q, 'The work moved on.', actor);
        facts.questions -= 1;
      }
  const said = deliveredNow.get(now.id) ?? [];
  deliveredNow.delete(now.id);
  if (handoverDue(facts)) {
    handOver(now, await handoverContent(now, deliveries), handoverSignature(facts));
    return;
  }
  for (const d of said)
    void coreService.say(now.id, 'delivery', {
      action: 'deliver',
      understood: `The delivery of the finished work in ${d.repo} has finished.`,
      reply: deliveredText(d),
    });
  await threadService.announce(now.id);
}

// ---- Merging on the operator's word (delivery.ts) -------------------------------

/** The go to merge kept with the thread's brief, and the lines it is kept as. */
async function goKept(threadId: number) {
  const brief = await threadBriefService.findForThread(threadId);
  const rows = (brief ? await briefAmendmentService.findForBrief(brief.id) : []).filter((a) =>
    isMergeGo(a.text),
  );
  return { brief: brief ?? null, rows, go: mergeGoOf(rows.map((r) => r.text)) };
}

/** Whether work of the thread a go covers is still on its way to being merged. */
async function onItsWay(thread: ThreadRow, pr: number | null): Promise<boolean> {
  const { facts, deliveries } = await handoverFacts(thread);
  if (pr !== null) {
    const named = deliveries.find((d) => d.prNumber === pr);
    return named !== undefined && (inMotion(named) || readyToMerge(named));
  }
  // A piece that waits for this very merge is not work on its way to it.
  const after = new Set(
    (await workItemService.findForThread(thread.id))
      .filter((i) => i.state === 'waiting' && readOrder(i.order).afterMerge)
      .map((i) => i.id),
  );
  return (
    facts.undelivered > 0 ||
    deliveries.some((d) => inMotion(d) || readyToMerge(d)) ||
    facts.items.some(
      (i) =>
        !after.has(i.id) && (i.state === 'working' || i.state === 'waiting' || i.state === 'held'),
    )
  );
}

/**
 * Why a piece asked for together with a merge still waits: the thread holds
 * a go to merge, and work it covers is not merged yet. Null once it is, or
 * once nothing is coming (the go was taken back, or the delivery stopped on
 * a question for the operator, whose answer then decides).
 */
workService.onMergeWait(async (threadId) => {
  const thread = await threadService.findById(threadId);
  if (!thread || thread.closedAt) return null;
  const { go } = await goKept(threadId);
  if (!go) return null;
  const deliveries = (await deliveryService.findForThread(threadId)) as DeliveryRow[];
  const coming = deliveries.filter(
    (d) => (inMotion(d) || readyToMerge(d)) && (go.pr === null || d.prNumber === go.pr),
  );
  // Work the gate has not taken up yet (committed since its last look) is coming too.
  const untaken =
    go.pr === null &&
    (await deliveryGateService.standing(thread)).some(
      (s) => s.undelivered && s.delivery?.stage !== 'stuck',
    );
  if (coming.length === 0 && !untaken) return null;
  const what = coming
    .map((d) => (d.prNumber ? `${d.repo} pull request #${d.prNumber}` : d.repo))
    .join(', ');
  return `It starts once the merge you asked for is made${what ? ` (${what})` : ''}: that work is still going through its checks and review.`;
});

/** Merge what a go covers and is ready now. What was done, in words; null when nothing was ready. */
async function mergeReady(
  thread: ThreadRow,
  pr: number | null,
  actor: Actor,
): Promise<string | null> {
  const ready = ((await deliveryService.findForThread(thread.id)) as DeliveryRow[]).filter(
    (d) => readyToMerge(d) && (pr === null || d.prNumber === pr),
  );
  if (ready.length === 0) return null;
  return deliveryGateService.merge(
    thread.id,
    actor,
    ready.map((d) => d.id),
  );
}

/** A go that is over: its lines among the brief's changes are rewritten to say so. */
async function endGo(threadId: number, which: 'always' | 'once', actor: Actor): Promise<number> {
  const { rows } = await goKept(threadId);
  let ended = 0;
  for (const row of rows) {
    if (row.text.startsWith(MERGE_GO_ALWAYS) !== (which === 'always')) continue;
    await briefAmendmentService.update(row.id, { text: spentGo(row.text) }, actor);
    ended++;
  }
  return ended;
}

/** The operator's word on merging, from their line: carried out, and said. */
coreService.onMerge(async (thread, { how, pr }, actor) => {
  if (how === 'ask') {
    const ended = await endGo(thread.id, 'always', actor);
    return ended > 0
      ? 'I will ask before merging anything in this thread from now on.'
      : 'I had no standing go to merge here, so nothing changes: I merge only when you say so.';
  }
  const { brief, go } = await goKept(thread.id);
  const said: string[] = [];
  if (how === 'always' && go?.kind !== 'always') {
    if (brief)
      await briefAmendmentService.create(
        { brief_id: brief.id, text: MERGE_GO_ALWAYS, entry_id: null },
        actor,
      );
    else
      said.push(
        'This thread has no brief to keep a standing go with, so I have merged only what is ready now.',
      );
  }
  const scope = how === 'now' ? pr : null;
  const deliveries = (await deliveryService.findForThread(thread.id)) as DeliveryRow[];
  if (scope !== null && !deliveries.some((d) => d.prNumber === scope))
    return `Pull request #${scope} is not one this thread's work is delivered in, so I have not merged it.${
      deliveries.some((d) => d.prNumber)
        ? ` This thread has ${deliveries
            .filter((d) => d.prNumber)
            .map((d) => `#${d.prNumber} (${d.repo})`)
            .join(', ')}.`
        : ''
    }`;
  const merged = await mergeReady(thread, scope, actor);
  if (merged) said.unshift(merged);
  const after = ((await deliveryService.findForThread(thread.id)) as DeliveryRow[]).filter(
    (d) => scope === null || d.prNumber === scope,
  );
  said.push(...mergeWaitingText(after));
  const waiting = await onItsWay(thread, scope);
  // Something is still on its way: the go is kept, so it is merged when it gets there.
  if (how === 'now' && waiting && go === null && brief)
    await briefAmendmentService.create(
      { brief_id: brief.id, text: onceGo(scope), entry_id: null },
      actor,
    );
  if (!merged && !waiting && said.length === 0)
    said.push('There is nothing to merge: no pull request of this thread is open.');
  else if (!merged && waiting && !said.some((s) => s.includes('as soon as')))
    said.push(
      'Nothing is ready to merge yet. I will merge the finished work as soon as it has passed its checks and review, without asking again.',
    );
  if (how === 'always')
    said.push(
      "From now on I merge this thread's finished work myself once its checks and review have passed.",
    );
  await threadService.announce(thread.id);
  return said.join(' ');
});

/**
 * The gate looked at a thread that has a go to merge: what is ready is
 * merged, and said; a go for the work then on its way is spent once nothing
 * of it is left.
 */
async function mergeUnderGo(thread: ThreadRow, actor: Actor): Promise<void> {
  const { go } = await goKept(thread.id);
  if (!go) return;
  const merged = await mergeReady(thread, go.pr, actor);
  if (merged)
    void coreService.say(thread.id, 'delivery', {
      action: 'merge',
      understood: 'Finished work passed its checks and review, and was merged on your word.',
      reply: merged,
    });
  if (go.kind === 'once' && !(await onItsWay(thread, go.pr))) await endGo(thread.id, 'once', actor);
  // Pieces that waited for the merge start now that it is made.
  if (merged) void workService.startWaiting().catch(() => undefined);
}

const UNDERSTOOD: Record<SendBack['why'], string> = {
  uncommitted: 'Finished work was left uncommitted, and went back to be committed.',
  checks: 'The checks failed on finished work, and it went back to be fixed.',
  review: 'The review found things to fix, and the work went back to be fixed.',
  operator: 'You sent finished work back with your notes.',
  merge: 'A pull request could not be merged, and its branch is being brought up to date.',
};

// Threads a question about a stuck delivery is being put in right now.
const asking = new Set<number>();

/** Ask the operator, once, about finished work that cannot move by itself. */
function askStuck(thread: ThreadRow, d: DeliveryRow, why: string): void {
  asking.add(thread.id);
  const fixed: FixedTurn = {
    action: 'ask',
    still: async () => {
      const now = await deliveryService.findById(d.id);
      return now?.stage === 'stuck' && !isSettled(now);
    },
    speak: (reply) => reply ?? `I could not deliver the work in ${d.repo}: ${why}.`,
    after: async (decision, actor) => {
      for (const q of await operatorQuestionService.findOpenForThread(thread.id))
        if (isStuckAsk(q)) await withdraw(q, 'Asked again.', actor);
      await operatorQuestionService.create(
        {
          session_id: null,
          thread_id: thread.id,
          question: decision?.ask?.question ?? stuckQuestion(d, why),
          options: STUCK_CHOICES.map((c) => ({
            label: c.label,
            detail: c.detail,
            action: {
              do: 'core_choice',
              about: 'delivery',
              choice: c.choice,
              thread_id: thread.id,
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
    },
  };
  void coreService
    .turn(thread.id, 'delivery', null, undefined, stuckHappened(d, why), undefined, fixed)
    .catch((error) => console.error('core could not ask about a delivery', thread.id, error))
    .finally(() => asking.delete(thread.id));
}

onCoreGate({
  atRest: async (thread, repo) => atRest(await restItems(thread), repo),

  // What the operator asked for is their own lines (the gate reads those) and
  // the brief the core keeps from them; the orders the core wrote for its
  // pieces are its own reading, and are not what the work is judged against.
  async asked(thread, repo) {
    const brief = await threadBriefService.findForThread(thread.id);
    const amendments = brief ? await briefAmendmentService.findForBrief(brief.id) : [];
    // The plan the work was laid out as: the review judges the change against
    // every step of it, not against the piece that happened to finish last.
    const [plan] = await planService.findLatestForThreads([thread.id]);
    const steps: WantStep[] =
      plan && plan.draftedBy_id === null
        ? (await planStepService.findForPlan(plan.id)).map((s) => ({
            key: s.key,
            title: s.title,
            state: s.state,
            ask: s.ask,
            repos: Array.isArray(s.repos) ? (s.repos as string[]) : null,
          }))
        : [];
    const reports: string[] = [];
    for (const item of await workItemService.findForThread(thread.id)) {
      if (item.state !== 'done' || item.packet_id === null) continue;
      const p = await resultPacketService.findById(item.packet_id);
      if (p)
        reports.push(
          `${item.title}:\n${packetText({ ...p, details: p.details as PacketDetails | null }, true)}`,
        );
    }
    return {
      asks: brief
        ? [
            [
              `What the whole work is, as Mycroft has it on record: ${brief.summary}`,
              `What the operator wants from it: ${brief.wants}`,
              ...amendments.map((a) => `Changed along the way: ${a.text}`),
            ].join('\n'),
          ]
        : [],
      report: reports.join('\n\n') || null,
      whole:
        repo === undefined
          ? null
          : wholeWant({
              brief: brief ? { summary: brief.summary, wants: brief.wants } : null,
              amendments: amendments.map((a) => a.text),
              steps,
              repo,
            }),
    };
  },

  // Held by the operator: a piece of the thread's work is held where it is
  // (the same reading as the plan's, plan.service.ts).
  held: async (thread) =>
    (await workItemService.findForThread(thread.id)).some((i) => i.state === 'held'),

  // A send-back is a fresh piece of work, with the failure in its order.
  async sendBack(thread, d, back) {
    const { title, ask } = fixOrder(d, back);
    // A handover that offers to merge this pull request no longer says what
    // is true: it is taken back, and the thread is handed over again once the
    // branch is up to date and delivered.
    if (back.why === 'merge' && back.conflict) {
      const actor = await systemActor();
      for (const q of await operatorQuestionService.findOpenForThread(thread.id))
        if (isHandoverAsk(q))
          await withdraw(
            q,
            `The pull request for ${d.repo} came to conflict with ${d.base}. It is being brought up to date, and this is handed over again when that is delivered.`,
            actor,
          );
    }
    // The fix is work in that one repo: it waits on, and holds up, nothing else.
    const item = await workService.add(
      thread,
      await workService.orderFor(thread.id, title, ask, { repos: [d.repo], fix: true }),
    );
    void workService.launch(item.id);
    // The operator's own send-back is said by the turn that answers them.
    if (back.why !== 'operator')
      void coreService.say(thread.id, 'delivery', {
        action: 'send_back',
        understood: UNDERSTOOD[back.why],
        reply: sentBackText(d, back, title),
      });
  },

  // The work cannot move by itself: one question, in the thread, in the
  // core's words, with the three fixed choices.
  async ask(thread, d, why) {
    askStuck(thread, d, why);
  },

  moved(thread, d, what) {
    if (what === 'opened')
      void coreService.say(thread.id, 'delivery', {
        action: 'deliver',
        understood: `The finished work in ${d.repo} is pushed and its pull request is open.`,
        reply: openedText(d),
      });
    else if (what === 'local')
      // Said once, when it is recorded: the repo has no remote, so the work
      // is committed here and can go no further. The handover says it again.
      void coreService.say(thread.id, 'delivery', {
        action: 'deliver',
        understood: `The finished work in ${d.repo} is committed, and there is nowhere to push it.`,
        reply: localText(d),
      });
    else deliveredNow.set(thread.id, [...(deliveredNow.get(thread.id) ?? []), d]);
  },

  looked: settleUp,

  answered: (threadId, actor, work) =>
    coreService.answered(threadId, actor, async () => ({ text: await work(), launch: [] })),
});

/** The handover's question, answered: merge, change something, or not now. */
function carryHandoverChoice(
  choice: HandoverChoice,
  threadId: number,
  typed: string | undefined,
  actor: Actor,
): Promise<string> {
  return coreService.answered(threadId, actor, async () => ({
    text: await carryHandover(choice, threadId, typed, {
      merge: (id) => deliveryGateService.merge(id, actor),
      async startWork(id, ask) {
        const thread = await threadService.findById(id);
        if (!thread) throw new Error('The thread is no longer there.');
        // PLACEHOLDER, not measured: how much of the operator's words names the piece.
        const title = (ask.split('\n')[0] ?? ask).slice(0, 60);
        const item = await workService.add(
          thread,
          await workService.orderFor(thread.id, title, ask),
        );
        // Asked for with a merge that is still on its way (the go is kept
        // before the answer is carried out): it starts once the merge is made.
        await workService.afterMerge(thread.id, [item.id]);
        void workService.launch(item.id);
        return item.title;
      },
    }),
    launch: [],
  }));
}

// A handover asked before the core's questions had an action of their own.
onCoreRelease(async (action, typed, actor) => {
  const threadId = action.items[0]?.thread_id;
  if (threadId === undefined || action.core === undefined)
    return 'That question names no thread, so nothing was done.';
  return carryHandoverChoice(action.core, threadId, typed, actor);
});

// A choice on one of the core's own questions: the thread handed over, or
// finished work that could not be delivered. What was done is said by the
// core, in the thread.
const SETTLE_AS = { deliver: 'deliver', send_back: 'send_back', leave: 'hold' } as const;
onQuestionAction('core_choice', async (action, typed, actor) => {
  const { choice } = action;
  if (choice === 'merge' || choice === 'change' || choice === 'not_now')
    return carryHandoverChoice(choice, action.thread_id, typed, actor);
  // A step of the plan that failed or was set aside (core.service.ts asks it).
  if (choice === 'retry_step' || choice === 'drop_step' || choice === 'stop_plan')
    return coreService.planChoice(action.thread_id, action.step, choice, actor);
  return coreService.answered(action.thread_id, actor, async () => ({
    text: await deliveryGateService.settle(action.thread_id, SETTLE_AS[choice], typed, actor),
    launch: [],
  }));
});

// A piece of work came to rest: the thread's repos may be free for the gate.
// A piece that touches no repo changes nothing the gate has not seen, so it
// only has it look again; one that works in the repos has just finished them.
workService.onRest((item) => {
  void (async () => {
    const thread = await threadService.findById(item.thread_id);
    if (!thread?.core || thread.closedAt) return;
    const touches = workService.touches(item, await workService.reposOf(thread)).length > 0;
    await look(thread, item.state === 'done' && touches ? 'finished' : 'again');
  })().catch((error) => console.error('core could not look at finished work', item.id, error));
});

// Whether a thread is handed over as it now stands: asked when the last piece
// of a plan or a line finishes, so its "that is done" is not written beside
// the handover that says the same (core.service.ts, telling.ts).
coreService.onHandsOver(async (thread) => handoverDue((await handoverFacts(thread)).facts));

export const coreDeliverService = {
  /**
   * The stalled check for finished work (stalled.job.ts): a repo with
   * commits that are not delivered, nothing at work in it and no delivery
   * moving is taken through the gate now, and a thread that became ready with
   * nobody there to hand it over is handed over. A delivery that waits on the
   * operator with no question open (it was being asked as the server went
   * down) is asked about again. Returns the repos whose delivery was started.
   */
  async unstall(thread: ThreadRow): Promise<string[]> {
    if (!thread.core || thread.closedAt) return [];
    await noteTrees(thread);
    const standing = await deliveryGateService.standing(thread);
    if (standing.every((s) => !s.undelivered && !s.delivery)) {
      // No repo was changed: a thread whose work made plain files is handed over too.
      // Only one whose work came to rest with nothing said since is looked
      // at here, so a thread told of long ago is never handed over late, and
      // its folder is not read at every check.
      const items = await workItemService.findForThread(thread.id);
      const rested = items.flatMap((i) => (i.finishedAt ? [i.finishedAt.getTime()] : []));
      const [turn] = await coreTurnService.latestForThread(thread.id, 1);
      if (
        restedUnspoken(
          rested.length > 0 ? new Date(Math.max(...rested)) : null,
          turn?.createdAt ?? null,
        )
      )
        await settleUp(thread);
      return [];
    }
    const items = await restItems(thread);
    const stalled = undeliveredRepos({
      closed: false,
      looking: deliveryGateService.isLooking(thread.id),
      repos: standing.map((s) => ({
        repo: s.repo,
        undelivered: s.undelivered,
        stage: s.delivery?.stage ?? null,
        atRest: atRest(items, s.repo),
      })),
    });
    if (stalled.length > 0) {
      // Not waited for: a look can run a review, which takes minutes.
      void look(thread, 'again').catch(() => undefined);
      return stalled;
    }
    if (deliveryGateService.isLooking(thread.id)) return [];
    // Work that was taken back out of its branch leaves nothing to ask about.
    const emptied = await deliveryGateService.closeEmpty(thread);
    // Stuck, waiting on the operator, and nothing asks them: asked again.
    const open = await operatorQuestionService.findOpenForThread(thread.id);
    if (!open.some(isStuckAsk) && !asking.has(thread.id))
      for (const s of emptied > 0 ? await deliveryGateService.standing(thread) : standing) {
        const d = s.delivery;
        if (d?.stage !== 'stuck' || isSettled(d)) continue;
        askStuck(thread, d, d.reason ?? 'it cannot move by itself');
        break;
      }
    await settleUp(thread);
    return [];
  },
};
