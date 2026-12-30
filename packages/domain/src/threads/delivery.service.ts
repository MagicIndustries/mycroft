import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { createSystemActor, type Actor } from '@hodor/core';
import type { DeliveryCheckRun } from '@app/shared/delivery/delivery.constants.js';
import type { Delivery as DeliveryRow } from '@app/shared/delivery/delivery.schemas.js';
import type { QuestionAction } from '@app/shared/operatorQuestion/question.js';
import type { PacketDetails } from '@app/shared/resultPacket/resultPacket.schemas.js';
import type { Thread as ThreadRow } from '@app/shared/thread/thread.schemas.js';
import type { ThreadWorktree as WorktreeRow } from '@app/shared/threadWorktree/threadWorktree.schemas.js';
import { alerts } from '#providers';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { bridgeService } from '../bridge/bridge.service.js';
import { busMessageService } from '../busMessage/busMessage.service.js';
import { decisionsService } from '../decisions/decisions.service.js';
import { deliveryService } from '../delivery/delivery.service.js';
import { operatorQuestionService } from '../operatorQuestion/operatorQuestion.service.js';
import { mergeConflictService } from '../mergeConflict/mergeConflict.service.js';
import { onQuestionAction, onSettleDelivery } from '../questions/questions.service.js';
import { deploymentsService, onDeploymentFinished } from '../deploy/deployments.service.js';
import { noteOwn } from '../orchestrator/own.js';
import { askClaude } from '../ownCall/ask.js';
import { forThread } from '../ownCall/context.js';
import { projectFolderService } from '../projectFolder/projectFolder.service.js';
import { planService } from '../plan/plan.service.js';
import { planStepService } from '../planStep/planStep.service.js';
import { resultPacketService } from '../resultPacket/resultPacket.service.js';
import { threadService } from '../thread/thread.service.js';
import { threadEntryService } from '../threadEntry/threadEntry.service.js';
import { threadWorktreeService } from '../threadWorktree/threadWorktree.service.js';
import {
  checkRunState,
  CONFLICT_FIX,
  deliveredLine,
  gateApplies,
  type GateFacts,
  type GateStep,
  GONE,
  HELD,
  isLeft,
  isMerged,
  MAX_ROUNDS,
  MERGED_INTO,
  MORE_SINCE,
  holdsHead,
  NOWHERE,
  remoteKind,
  standingLine,
  TAKEN_AS_IS,
  logExcerpt,
  nextStep,
  type SendBack,
  stageAfter,
} from './doneGate.js';
import { packetText, standingResult } from './packets.js';
import { messageKey, saysReady } from './readyWords.js';
import {
  adjustmentLines,
  findingLines,
  readReviewAnswer,
  REVIEWER_INSTRUCTIONS,
  REVIEWER_SCHEMA,
  reviewQuestion,
} from './reviewer.js';
import { tellThread } from './tell.js';
import {
  classify,
  needsBlock,
  needsLine,
  noteMeans,
  numbered,
  type ReportItem,
  reportDue,
  reportHeadline,
  reportSignature,
  reportText,
  splitAnswer,
} from './deliveryReport.js';
import { onLanded } from './mergeRelay.service.js';
import { cards, closeThreadBy, holdCloseWhile, onThreadClosed } from './threads.service.js';
import { attempt, prBody } from './commandFailure.js';
import { FETCH_TIMEOUT_MS, baseOf, git, remoteSlug } from './workspace.js';

// The done gate's effects (the rules are doneGate.ts). For each branch a
// thread worked on, when its session has finished: push it, open its pull
// request, wait for CI, have an independent reviewer check it, and only then
// call it delivered. A failure goes back to the session that did the work, to
// fix; the operator is asked only when the work cannot move by itself.
// Every step is recorded as a background line on the thread
// ('Delivering finished work'), and the outcome as a result packet.

const run = promisify(execFile);
const GH_TIMEOUT_MS = 60_000;
// PLACEHOLDER, not measured: how long one review may take before it is given
// up as unsure. Doubled from six minutes when the diff it may read grew five
// times (reviewer.ts, DIFF_CAP). Replace with the slowest review seen, plus room.
const REVIEW_TIMEOUT_MS = 12 * 60_000;
// The most steps one look takes before it stops; each step changes the facts,
// so a branch moves at most push → pull request → checks → review → delivered.
const MOST_STEPS = 8;

export const reviewModel = () => process.env['MYCROFT_REVIEW_MODEL'] || 'opus';

/**
 * What a thread Mycroft's core speaks for does differently at the gate. Such
 * a thread has no session to send anything back to: its work is done in
 * pieces, each by a fresh worker, and the core is the only voice the operator
 * hears. The core registers itself (core/deliver.service.ts), so this file
 * never imports it.
 */
export interface CoreGate {
  /** Whether no piece of the thread's work is still to do at this repo of it, so the gate may take what is in it. */
  atRest(thread: ThreadRow, repo: string): Promise<boolean>;
  /**
   * What was asked for and what the pieces reported, for the pull request and
   * the reviewer. `whole` is the whole of what the operator wants from the
   * thread (its brief, what changed it, its plan's steps), which the review
   * of `repo` is judged against.
   */
  asked(
    thread: ThreadRow,
    repo?: string,
  ): Promise<{ asks: string[]; report: string | null; whole?: string | null }>;
  /** Whether the operator holds the thread where it is: nothing new is then started for it. */
  held(thread: ThreadRow): Promise<boolean>;
  /** Finished work goes back to be fixed: a fresh piece of work is started for it. */
  sendBack(thread: ThreadRow, d: DeliveryRow, back: SendBack): Promise<void>;
  /** The work cannot move by itself: the core asks the operator, once, in the thread. */
  ask(thread: ThreadRow, d: DeliveryRow, why: string): Promise<void>;
  /**
   * A step the operator should hear of was taken: its pull request was
   * opened, it is delivered, or (`local`) it is committed in a repo with no
   * remote and can go no further.
   */
  moved(thread: ThreadRow, d: DeliveryRow, what: 'opened' | 'delivered' | 'local'): void;
  /** A look at the thread is over, or one of its deliveries was settled: it may be ready to hand over. */
  looked(thread: ThreadRow): Promise<void>;
  /** The operator answered the core's question about a delivery: `work` carries it out, and the core says so in the thread. */
  answered(threadId: number, actor: Actor, work: () => Promise<string>): Promise<string>;
}
let coreGate: CoreGate | null = null;
export function onCoreGate(core: CoreGate): void {
  coreGate = core;
}

// A trial instance marks the pull requests it opens, so nobody takes one for
// real work (MYCROFT_PR_TITLE_PREFIX; unset everywhere else).
const prTitle = (title: string) =>
  `${process.env['MYCROFT_PR_TITLE_PREFIX'] ?? ''}${title}`.slice(0, 200);

/**
 * Whether a delivery is delivered as the branch now stands: reviewed at this
 * commit, or taken as it is by the operator (or merged) with nothing
 * committed since it was pushed.
 */
const deliveredAt = (
  d: Pick<DeliveryRow, 'stage' | 'reviewSha' | 'headSha'> | null | undefined,
  head: string | null,
): boolean =>
  d?.stage === 'delivered' && head !== null && (head === d.reviewSha || head === d.headSha);

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  if (!system) system = createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

async function gh(tree: string, args: string[]): Promise<string | null> {
  try {
    const { stdout } = await run('gh', args, {
      cwd: tree,
      timeout: GH_TIMEOUT_MS,
      maxBuffer: 16 * 1024 * 1024,
    });
    return stdout.trim();
  } catch {
    return null;
  }
}

async function slugOf(tree: string): Promise<string | null> {
  const remote = await git(tree, 'remote', 'get-url', 'origin');
  return remote ? remoteSlug(remote) : null;
}

/** The open, closed or merged pull request whose head is this branch, newest first. */
async function prFor(
  tree: string,
  slug: string,
  branch: string,
  head: string,
  base: string,
): Promise<(NonNullable<GateFacts['pr']> & { mergeable: string }) | null | undefined> {
  const out = await gh(tree, [
    'pr',
    'list',
    '-R',
    slug,
    '--head',
    branch,
    '--state',
    'all',
    '--limit',
    '5',
    '--json',
    'number,url,state,mergeable,headRefOid',
  ]);
  if (out === null) return undefined;
  const list = JSON.parse(out) as {
    number: number;
    url: string;
    state: string;
    mergeable?: string;
    headRefOid?: string;
  }[];
  const found = list.find((p) => p.state === 'OPEN') ?? list[0];
  // A merged pull request is the branch's only while the branch holds nothing
  // more: commits made since are in no pull request, and get one of their own.
  let pick = found;
  if (found?.state === 'MERGED' && found.headRefOid !== head) {
    await git(tree, 'fetch', '--quiet', 'origin', base);
    const changed = await git(tree, 'diff', '--name-only', `origin/${base}...HEAD`);
    if (!holdsHead({ state: 'MERGED', head: found.headRefOid ?? null }, head, Boolean(changed)))
      pick = undefined;
  }
  return pick
    ? {
        number: pick.number,
        url: pick.url,
        state: pick.state as 'OPEN' | 'CLOSED' | 'MERGED',
        // GitHub's own word on whether it can merge: MERGEABLE, CONFLICTING or UNKNOWN.
        mergeable: pick.mergeable ?? 'UNKNOWN',
      }
    : null;
}

/** The check runs and commit statuses GitHub has on one commit; null when they could not be read. */
async function checksOn(
  tree: string,
  slug: string,
  sha: string,
): Promise<DeliveryCheckRun[] | null> {
  const runs = await gh(tree, [
    'api',
    `repos/${slug}/commits/${sha}/check-runs?per_page=100`,
    '--jq',
    '[.check_runs[] | {name, status, conclusion, url: .html_url}]',
  ]);
  const statuses = await gh(tree, [
    'api',
    `repos/${slug}/commits/${sha}/status`,
    '--jq',
    '[.statuses[] | {name: .context, state, url: .target_url}]',
  ]);
  if (runs === null) return null;
  const all = [
    ...(JSON.parse(runs) as {
      name: string;
      status: string;
      conclusion: string | null;
      url: string;
    }[]),
    ...((statuses ? JSON.parse(statuses) : []) as {
      name: string;
      state: string;
      url: string | null;
    }[]),
  ];
  return all.map((r) => ({
    name: r.name,
    state: checkRunState(r),
    ...(r.url ? { url: r.url } : {}),
  }));
}

/** The end of the logs of failed GitHub Actions runs, for the one who fixes them; null when none could be read. */
async function failedLog(
  tree: string,
  slug: string,
  failed: DeliveryCheckRun[],
): Promise<string | null> {
  const runs = new Set<string>();
  for (const r of failed) {
    const id = /\/actions\/runs\/(\d+)/.exec(r.url ?? '')?.[1];
    if (id) runs.add(id);
  }
  const logs: string[] = [];
  for (const id of runs) {
    const out = await gh(tree, ['run', 'view', id, '-R', slug, '--log-failed']);
    if (out) logs.push(out);
  }
  const all = logs.join('\n').trim();
  return all ? logExcerpt(all) : null;
}

/** What the gate needs to know of one branch now. */
async function factsOf(
  tree: string,
  slug: string,
  branch: string,
  baseSha: string,
  delivery: DeliveryRow | null,
  /**
   * A thread the core speaks for: whether the open pull request can be merged
   * is read too, since a conflict there is put right by a piece of work.
   */
  core?: { held: boolean },
): Promise<GateFacts | null> {
  const head = await git(tree, 'rev-parse', 'HEAD');
  if (!head) return null;
  await git(tree, 'fetch', '--quiet', 'origin', branch);
  const remoteHead = await git(
    tree,
    'rev-parse',
    '--verify',
    '--quiet',
    `refs/remotes/origin/${branch}`,
  );
  const ahead = Number(await git(tree, 'rev-list', '--count', `${baseSha}..HEAD`)) || 0;
  const status = await git(tree, 'status', '--porcelain');
  const base = delivery?.base ?? (await baseOf(tree)).replace(/^origin\//, '');
  const pr = await prFor(tree, slug, branch, head, base);
  if (pr === undefined) return null;
  const checks = remoteHead === head && pr ? await checksOn(tree, slug, head) : null;
  return {
    uncommitted: status ? status.split('\n').filter(Boolean).length : 0,
    ahead,
    head,
    remoteHead,
    pr: pr ? { number: pr.number, url: pr.url, state: pr.state } : null,
    checks,
    // GitHub's own word is used, not the merge relay's record: it is what
    // stops the checks and the merge, it is read in the call already made for
    // the pull request, and it speaks of the branch as pushed.
    ...(core && pr?.state === 'OPEN'
      ? {
          mergeable:
            pr.mergeable === 'CONFLICTING'
              ? ('conflict' as const)
              : pr.mergeable === 'MERGEABLE'
                ? ('clean' as const)
                : ('unknown' as const),
          held: core.held,
        }
      : {}),
    delivery: delivery
      ? {
          stage: delivery.stage,
          headSha: delivery.headSha,
          pushedAt: delivery.pushedAt,
          reviewSha: delivery.reviewSha,
          review: delivery.review,
          rounds: delivery.rounds,
          reason: delivery.reason,
        }
      : null,
    now: new Date(),
  };
}

/** Whether this branch goes through the gate itself, or is carried on by other work. */
async function applies(thread: ThreadRow, worktree: WorktreeRow): Promise<boolean> {
  // A thread the core speaks for: its work in a repo goes through the gate
  // once no piece of work is at that repo. Never carried on by another thread.
  if (thread.core) return coreGate ? coreGate.atRest(thread, worktree.name) : false;
  const step = await planStepService.findByThread(thread.id);
  if (step) {
    // A plan step: carried on by a step that depends on it, or by the plan's
    // own thread when the plan was drafted as one combined result. Otherwise
    // each step's work is delivered by itself (trial plan of threads 363 and
    // 364, 2026-12-27: two separate changes asked for, two pull requests).
    const plan = await planService.findById(step.plan_id);
    const hasDependents = (await planStepService.findForPlan(step.plan_id)).some((s) =>
      (s.dependsOn ?? []).includes(step.key),
    );
    return gateApplies({
      hasDependents: hasDependents || plan?.combined === true,
      parentCarries: false,
    });
  }
  // A split a session asked for, whose branch started from the waiting
  // thread's branch of the same repo: that thread carries on with it.
  let parentCarries = false;
  if (thread.parent_id !== null && thread.relation === 'blocking') {
    const theirs = await threadWorktreeService.findInFolder(thread.parent_id, worktree.folder_id);
    parentCarries = theirs !== undefined;
  }
  return gateApplies({ hasDependents: false, parentCarries });
}

/** What was asked for: the thread's prompts, oldest first. */
async function asksOf(threadId: number): Promise<string[]> {
  return (await threadEntryService.findForThreads([threadId]))
    .filter((e) => e.kind === 'prompt')
    .map((e) => e.body);
}

async function rulesFor(thread: ThreadRow): Promise<string[]> {
  const rows = await decisionsService.applying([
    { thread_id: thread.id, project_id: thread.project_id },
  ]);
  return rows
    .filter((r) => r.review !== 'wrong' && r.review !== 'superseded')
    .map((r) => `${r.title}: ${r.decision}`);
}

async function repoInstructions(tree: string): Promise<string | null> {
  for (const name of ['CLAUDE.md', 'AGENTS.md']) {
    const path = join(tree, name);
    if (existsSync(path)) return readFile(path, 'utf8').catch(() => null);
  }
  return null;
}

/** The agent's own standing result, as text. */
async function agentReport(threadId: number): Promise<string | null> {
  const packets = (await resultPacketService.findForThreads([threadId])).filter(
    (p) => p.source === 'agent',
  );
  const p = standingResult(packets);
  return p ? packetText({ ...p, details: p.details as PacketDetails | null }, true) : null;
}

// Files a reviewer is not shown, only listed in the stat: generated, so read
// by no one. A migration snapshot of 780,000 characters cut a review off before
// any source code (thread 201, 2026-12-27).
const UNREVIEWED = [
  ':(exclude,glob)**/migrations/meta/**',
  ':(exclude,glob)**/*.gen.ts',
  ':(exclude,glob)**/*.gen.tsx',
  ':(exclude,glob)**/openapi.json',
  ':(exclude,glob)**/pnpm-lock.yaml',
  ':(exclude,glob)**/package-lock.json',
  ':(exclude,glob)**/yarn.lock',
  ':(exclude,glob)**/*.snap',
];

/** Ask the independent reviewer about the branch as it stands. */
async function review(
  thread: ThreadRow,
  d: DeliveryRow,
  checks: DeliveryCheckRun[],
): Promise<ReturnType<typeof readReviewAnswer>> {
  const range = `origin/${d.base}...HEAD`;
  await git(d.tree, 'fetch', '--quiet', 'origin', d.base);
  // The thread's work in its other repos, so a change that spans two repos is
  // judged whole (threads 201 and 202, 2026-12-27: the reviewer saw only the
  // core half and asked the operator for the app's).
  const others: { repo: string; branch: string; tree: string; stat: string; diff: string }[] = [];
  for (const w of await threadWorktreeService.findForThread(thread.id)) {
    if (w.tree === d.tree || w.landedAt !== null || !existsSync(w.tree)) continue;
    const found = await baseOf(w.tree);
    const base = found === 'HEAD' ? w.baseSha : found;
    const otherRange = `${base}...HEAD`;
    const stat = (await git(w.tree, 'diff', '--stat', otherRange)) ?? '';
    if (stat.trim() === '') continue;
    others.push({
      repo: w.name,
      branch: w.branch,
      tree: w.tree,
      stat,
      diff: (await git(w.tree, 'diff', otherRange, '--', '.', ...UNREVIEWED)) ?? '',
    });
  }
  // Diffs of files too many to put in the question are written here for the
  // reviewer to read, with the worktrees, which it may read too.
  const notShownDir = join(tmpdir(), 'mycroft-review', `delivery-${d.id}-${Date.now()}`);
  // A thread the core speaks for has no session of its own: what was asked is
  // its brief and the orders of its pieces, and the report is theirs.
  const core = thread.core && coreGate ? await coreGate.asked(thread, d.repo) : null;
  const { prompt, notShown } = reviewQuestion({
    ...(core?.whole ? { whole: core.whole } : {}),
    thread: thread.title,
    repo: d.repo,
    branch: d.branch,
    others,
    asks: [...(await asksOf(thread.id)), ...(core?.asks ?? [])],
    rules: await rulesFor(thread),
    instructions: await repoInstructions(d.tree),
    report: core ? core.report : await agentReport(thread.id),
    checks,
    stat: (await git(d.tree, 'diff', '--stat', range)) ?? '',
    diff: (await git(d.tree, 'diff', range, '--', '.', ...UNREVIEWED)) ?? '',
    notShownDir,
  });
  for (const f of notShown) {
    await mkdir(dirname(f.file), { recursive: true });
    await writeFile(f.file, f.text);
  }
  const trees = [d.tree, ...others.map((o) => o.tree)];
  const asked = await forThread(thread.id, () =>
    askClaude({
      job: 'review',
      model: reviewModel(),
      system: REVIEWER_INSTRUCTIONS,
      prompt,
      schema: REVIEWER_SCHEMA,
      timeoutMs: REVIEW_TIMEOUT_MS,
      ...(notShown.length > 0 ? { read: [notShownDir, ...trees] } : {}),
    }),
  ).finally(() => rm(notShownDir, { recursive: true, force: true }).catch(() => undefined));
  return asked.ok
    ? readReviewAnswer(asked.answer)
    : {
        verdict: 'unsure',
        summary: `The review could not be made: ${asked.out.slice(0, 300)}`,
        findings: [],
        adjustments: [],
        unchecked: [],
      };
}

async function pack(
  thread: ThreadRow,
  kind: 'result' | 'progress' | 'blocked' | 'error',
  summary: string,
  details: PacketDetails,
  actor: Actor,
): Promise<void> {
  // In a thread the core speaks for, the core says what happened (a turn of
  // its own) and the delivery row is the record: no packet is written there.
  if (thread.core) return;
  await resultPacketService.record(
    {
      thread_id: thread.id,
      session_id: null,
      kind,
      source: 'code',
      summary,
      body: null,
      details: { ...details, about: 'delivery' },
    },
    actor,
  );
}

/** A thread's pieces as the report reads them: its state, deliveries and standing result. */
async function itemsOf(threads: ThreadRow[], actor: Actor): Promise<ReportItem[]> {
  const items: ReportItem[] = [];
  for (const card of await cards(threads, actor)) {
    const packets = (await resultPacketService.findForThreads([card.id])).filter(
      (p) => p.source === 'agent',
    );
    const standing = standingResult(packets);
    items.push({
      thread_id: card.id,
      title: card.title,
      state: card.state,
      closed: card.closedAt !== null,
      deliveries: (await deliveryService.findForThread(card.id)) as DeliveryRow[],
      needs: card.state === 'needs_you' ? (card.blocked ?? card.needs[0]?.reason ?? null) : null,
      result: standing?.summary ?? null,
      outputs: standing?.details?.outputs ?? [],
    });
  }
  return items;
}

const isSettle = (q: { options: unknown }) =>
  (q.options as { action?: { do?: string } }[]).some((o) => o.action?.do === 'settle_delivery');

/**
 * Ask the operator, in one numbered question on `where`, what to do with built
 * work the gate could not deliver by itself. Mycroft carries out the answer
 * itself (settle, below); no session reads it on the way. An older question of
 * the same kind on that thread is withdrawn, so there is only ever one.
 */
async function askSettle(
  where: ThreadRow,
  pieces: { n: number; item: ReportItem }[],
  actor: Actor,
): Promise<void> {
  for (const q of await operatorQuestionService.findOpenForThread(where.id))
    if (isSettle(q))
      await operatorQuestionService.update(
        q.id,
        { status: 'withdrawn', outcome: 'A newer question replaced it.' },
        actor,
      );
  const one = pieces.length === 1;
  const question = [
    one
      ? 'This work is built but not delivered.'
      : `${pieces.length} pieces of work are built but not delivered.`,
    '',
    ...pieces.flatMap((p) => [...needsBlock(p.n, p.item), '']),
    one
      ? 'Choose below, or type notes to send it back with them.'
      : 'Choose below for all of them, or answer by number: a line starting "2:" is for piece 2 alone ("2: deliver it", "2: hold", or notes to send it back with); words without a number go to all of them.',
  ].join('\n');
  const items = pieces.map((p) => ({ n: p.n, thread_id: p.item.thread_id }));
  await operatorQuestionService.create(
    {
      session_id: null,
      thread_id: where.id,
      question: question.slice(0, 4000),
      options: [
        {
          label: one ? 'Send it back with my notes' : 'Send them back with my notes',
          detail:
            'Type what should change; Mycroft gives each piece its notes and the review, and it carries on.',
          action: { do: 'settle_delivery', how: 'send_back', items },
        },
        {
          label: one ? 'Deliver it as it is' : 'Deliver them as they are',
          detail: 'Take it as delivered with the review as it stands.',
          action: { do: 'settle_delivery', how: 'deliver', items },
        },
        {
          label: 'I will look myself',
          detail: 'Nothing is sent; it waits for you.',
          action: { do: 'settle_delivery', how: 'look', items },
        },
      ],
      recommended: null,
      blocking: false,
      status: 'open',
      answer: null,
      answeredAt: null,
      outcome: null,
    },
    actor,
  );
  await alerts
    .send({
      kind: 'question',
      title: `Not delivered: ${where.title}`,
      body: pieces.map((p) => `${p.n}. ${p.item.title}: ${needsLine(p.item)}`).join('\n'),
    })
    .catch(() => undefined);
  await threadService.announce(where.id);
}

/**
 * Work that cannot move by itself. A piece of a batch is not asked about on
 * its own: it waits in the batch's delivery report, which asks once, in the
 * parent, for every piece that needs the operator (the operator, 2026-12-27:
 * the same issue asked in two child threads, with nothing to answer in the
 * parent). Work on its own is asked about in its own thread.
 */
async function askOperator(thread: ThreadRow, d: DeliveryRow, why: string, actor: Actor) {
  if (thread.core && coreGate) {
    // The core asks, once, in the thread, in its own words.
    await coreGate.ask(thread, d, why);
    return;
  }
  await pack(thread, 'blocked', `Built, not delivered: ${why}.`, {}, actor);
  const parent = thread.parent_id === null ? null : await threadService.findById(thread.parent_id);
  if (parent && parent.kind === 'work' && parent.owner === 'operator' && !parent.closedAt) {
    // The batch's report asks about it once the batch comes to rest; until
    // then it is asked about in the parent at once, so a stuck piece never
    // waits unseen behind siblings still at work (thread 205, 2026-12-28:
    // 224 and 225 stuck "reviewer could not tell", and nobody was asked).
    void reportFor(parent.id)
      .then(() => askStuckNow(parent, actor))
      .catch(() => undefined);
    await threadService.announce(thread.id);
    return;
  }
  const [item] = await itemsOf([thread], actor);
  if (item) await askSettle(thread, [{ n: 1, item }], actor);
}

/** The parent's open pieces stuck at the gate, asked about now unless a question for them is already up. */
async function askStuckNow(parent: ThreadRow, actor: Actor): Promise<void> {
  if ((await operatorQuestionService.findOpenForThread(parent.id)).some(isSettle)) return;
  const children = (await threadService.findChildren(parent.id)).filter(
    (c) => c.kind === 'work' && c.closedAt === null,
  );
  const stuck = numbered(await itemsOf(children, actor)).filter((r) =>
    r.item.deliveries.some((d) => d.stage === 'stuck' && !isLeft(d.reason)),
  );
  if (stuck.length > 0) await askSettle(parent, stuck, actor);
}

/** Carry out the operator's answer on built work: per piece, send it back, deliver it, or hold it. */
async function settle(
  action: {
    how: 'send_back' | 'deliver' | 'look' | 'hold';
    items: { n: number; thread_id: number }[];
  },
  typed: string | undefined,
  actor: Actor,
): Promise<string> {
  // "I will look myself" leaves the question's work waiting; "hold" (the
  // core's "Leave it") settles it, with or without words typed.
  if (action.how === 'look' && !typed) return 'Left for you to look at; nothing was sent.';
  const { all, each } = splitAnswer(
    typed ?? '',
    action.items.map((i) => i.n),
  );
  const said: string[] = [];
  for (const { n, thread_id } of action.items) {
    const thread = await threadService.findById(thread_id);
    if (!thread) continue;
    const note = each.get(n) ?? all;
    const how =
      action.how === 'hold'
        ? 'hold'
        : each.has(n)
          ? noteMeans(note)
          : action.how === 'look'
            ? 'hold'
            : action.how;
    const rows = ((await deliveryService.findForThread(thread_id)) as DeliveryRow[]).filter(
      (d) => d.stage === 'stuck' || d.stage === 'review_failed',
    );
    if (how === 'hold') {
      // Not asked about again until something about it changes.
      for (const d of rows) await deliveryService.update(d.id, { reason: HELD }, actor);
      if (thread.core) await coreGate?.looked(thread);
      said.push(thread.core ? 'left as it is' : `${n} held`);
      continue;
    }
    if (how === 'deliver') {
      for (const d of rows)
        await deliveryService.update(
          d.id,
          {
            stage: 'delivered',
            deliveredAt: new Date(),
            reason: TAKEN_AS_IS,
          },
          actor,
        );
      await pack(thread, 'result', 'Taken as it is, by the operator.', {}, actor);
      await finished(thread, actor);
      // What is said is where each repo now stands, exactly: taking work as
      // it is pushes and merges nothing.
      said.push(
        thread.core
          ? `taken as it is, and nothing was merged${rows.length > 0 ? ` (${rows.map((r) => `${r.repo}: ${standingLine({ ...r, reason: TAKEN_AS_IS })}`).join('; ')})` : ''}`
          : `${n} delivered as it is`,
      );
      continue;
    }
    const d = rows[0];
    if (thread.core && coreGate) {
      // A fresh piece of work takes the notes and the review, once for each repo.
      for (const r of rows) {
        await coreGate.sendBack(thread, r, { why: 'operator', note, notes: r.reviewNotes });
        await deliveryService.update(r.id, { stage: 'built', rounds: 0, reason: null }, actor);
      }
      said.push(
        rows.length > 0
          ? `sent back${note ? ' with your notes' : ''}, as a fresh piece of work`
          : 'it is not waiting any more',
      );
      continue;
    }
    await tellThread(
      thread_id,
      [
        'Mycroft: the operator sent this work back before it is delivered.',
        note ? `Their notes:\n${note}` : '',
        ...(d?.reviewNotes
          ? [
              '',
              `The review: ${d.reviewNotes.summary}`,
              ...findingLines(d.reviewNotes),
              ...adjustmentLines(d.reviewNotes),
            ]
          : []),
        '',
        'Make the changes, commit, and report_result again, saying what you changed for each point. Do not push: Mycroft pushes and checks again.',
      ]
        .filter((l, i, a) => l !== '' || a[i - 1] !== '')
        .join('\n'),
      actor,
      { kind: 'result', asked: true },
    );
    for (const r of rows)
      await deliveryService.update(r.id, { stage: 'built', rounds: 0, reason: null }, actor);
    said.push(`${n} sent back${note ? ' with your notes' : ''}`);
  }
  return said.length > 0
    ? `Done: ${said.join('; ')}.`
    : 'None of those pieces is waiting any more.';
}

onSettleDelivery((action, typed, actor) => {
  const threadId = action.items[0]?.thread_id;
  // The core's own question: what is done is said by the core, in the thread.
  return action.core && coreGate && threadId !== undefined
    ? coreGate.answered(threadId, actor, () => settle(action, typed, actor))
    : settle(action, typed, actor);
});

const checkLines = (runs: DeliveryCheckRun[]) =>
  runs.map((r) => `- ${r.name}${r.url ? `: ${r.url}` : ''}`);

/** Take one step for a branch, recording it. Returns the delivery as it now stands. */
async function take(
  step: GateStep,
  facts: GateFacts,
  thread: ThreadRow,
  d: DeliveryRow,
  actor: Actor,
): Promise<DeliveryRow> {
  const say = (summary: string, failed = false) =>
    noteOwn({
      kind: 'delivery',
      thread_id: thread.id,
      summary,
      failed,
      detail: { step: step.do, branch: d.branch },
    });
  const stage = stageAfter(step);
  const patch: Parameters<typeof deliveryService.update>[1] = stage ? { stage } : {};
  // A pull request already there for the branch and not on record (the
  // operator opened it by hand; thread 300, #649): it is this delivery's.
  // So is an open one that is not the one on record: the one on record was
  // merged, and what was committed since is in this one.
  if (
    facts.pr &&
    (d.prNumber === null || (facts.pr.state === 'OPEN' && d.prNumber !== facts.pr.number))
  ) {
    patch.prNumber = facts.pr.number;
    patch.prUrl = facts.pr.url;
  }
  // Merged, then worked on again: the record stops saying "merged" the moment
  // the new commits start through the gate, so nothing takes them for merged.
  if (d.reason?.startsWith(MERGED_INTO) && step.do !== 'delivered' && step.do !== 'nothing') {
    patch.reason = `${MORE_SINCE}${d.prNumber ? `pull request #${d.prNumber}` : 'it'} was merged into ${d.base}`;
    patch.deliveredAt = null;
    patch.review = null;
    patch.reviewSha = null;
    patch.reviewNotes = null;
    await say(
      `${d.repo}: ${d.branch} holds work committed after ${d.prNumber ? `pull request #${d.prNumber}` : 'it'} was merged; it goes through the gate in a pull request of its own`,
    );
  }
  switch (step.do) {
    case 'commit_first': {
      if (thread.core && coreGate)
        await coreGate.sendBack(thread, d, {
          why: 'uncommitted',
          files: ((await git(d.tree, 'status', '--porcelain')) ?? '').split('\n').filter(Boolean),
        });
      else
        await tellThread(
          thread.id,
          `Mycroft: your work in ${d.repo} has changes that are not committed. Commit what belongs to the work on ${d.branch} (leave out anything that does not), then report_result again. Do not push: Mycroft pushes it, opens the pull request and has it checked.`,
          actor,
          { kind: 'result', asked: true },
        );
      patch.headSha = facts.head;
      patch.rounds = d.rounds + 1;
      await say(`Sent "${thread.title}" back to commit its work on ${d.branch}`);
      break;
    }
    case 'push': {
      const pushed = await attempt(
        'git',
        ['-C', d.tree, 'push', '--quiet', '-u', 'origin', `HEAD:refs/heads/${d.branch}`],
        { timeout: FETCH_TIMEOUT_MS },
      );
      if ('failed' in pushed) {
        // The command and what it said are kept with the failure, and asked with it.
        patch.stage = 'stuck';
        patch.reason = `git push failed: ${pushed.failed}`;
        await say(`Could not push ${d.branch} of ${d.repo}: ${pushed.failed}`, true);
        const after = await deliveryService.update(d.id, patch, actor);
        await askOperator(
          thread,
          after as DeliveryRow,
          `Mycroft could not push ${d.branch}: ${pushed.failed}`,
          actor,
        );
        return after as DeliveryRow;
      }
      patch.headSha = facts.head;
      patch.pushedAt = new Date();
      patch.checks = 'pending';
      patch.checkRuns = null;
      // What was pushed is what the fix came to: whether it still conflicts is read afresh.
      if (d.reason === CONFLICT_FIX) patch.reason = null;
      await say(`Pushed ${d.branch} of ${d.repo} (${facts.head.slice(0, 7)})`);
      break;
    }
    case 'open_pr': {
      const slug = await slugOf(d.tree);
      const report =
        thread.core && coreGate
          ? (await coreGate.asked(thread)).report
          : await agentReport(thread.id);
      // A thread of many pieces has a report longer than GitHub takes as a
      // description (thread 300, 2026-12-30): it is cut, and says where the rest is.
      const body = prBody(
        [
          report ?? `Work of the Mycroft thread "${thread.title}".`,
          '',
          `Opened by Mycroft for thread ${thread.id} ("${thread.title}") once its work was finished. It is delivered when CI passes and an independent review has checked it.`,
        ].join('\n'),
        `The reports in full are in Mycroft thread ${thread.id} ("${thread.title}").`,
      );
      const made = slug
        ? await attempt(
            'gh',
            [
              'pr',
              'create',
              '-R',
              slug,
              '--head',
              d.branch,
              '--base',
              d.base,
              '--title',
              prTitle(thread.title),
              '--body',
              body,
            ],
            { cwd: d.tree, timeout: GH_TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024 },
          )
        : { failed: `the origin remote of ${d.tree} is not a GitHub repository Mycroft can name` };
      const url =
        'out' in made ? (made.out.split('\n').find((l) => l.startsWith('https://')) ?? null) : null;
      const number = url ? Number(url.split('/').pop()) : null;
      if (!url || !number) {
        // The command and what it said are kept with the failure, and asked with it.
        const failed =
          'failed' in made ? made.failed : `gh answered without a pull request link: ${made.out}`;
        patch.stage = 'stuck';
        patch.reason = `gh pr create failed: ${failed}`;
        await say(`Could not open a pull request for ${d.branch}: ${failed}`, true);
        const after = await deliveryService.update(d.id, patch, actor);
        await askOperator(
          thread,
          after as DeliveryRow,
          `Mycroft could not open a pull request for ${d.branch}: ${failed}`,
          actor,
        );
        return after as DeliveryRow;
      }
      patch.prNumber = number;
      patch.prUrl = url;
      await say(`Opened pull request #${number} for "${thread.title}": ${url}`);
      await pack(
        thread,
        'progress',
        `Pull request #${number} opened; waiting for CI.`,
        { branch: d.branch, pr: { number, url } },
        actor,
      );
      break;
    }
    case 'wait_checks':
      patch.checks = 'pending';
      patch.checkRuns = facts.checks;
      break;
    case 'fix_checks': {
      if (thread.core && coreGate) {
        // The fresh worker that fixes it knows nothing: it is given the
        // checks that failed and the end of their logs.
        const slug = await slugOf(d.tree);
        await coreGate.sendBack(thread, d, {
          why: 'checks',
          failed: step.failed,
          log: slug ? await failedLog(d.tree, slug, step.failed) : null,
        });
      } else
        await tellThread(
          thread.id,
          [
            `Mycroft: CI failed on ${d.branch}${d.prNumber ? ` (pull request #${d.prNumber})` : ''}. Failed checks:`,
            ...checkLines(step.failed),
            'Read the failures (`gh run view --log-failed`, or the links), fix them, commit, and report_result again. Do not push: Mycroft pushes and checks again.',
          ].join('\n'),
          actor,
          { kind: 'result', asked: true },
        );
      patch.checks = 'failed';
      patch.checkRuns = facts.checks;
      patch.headSha = facts.head;
      patch.rounds = d.rounds + 1;
      await say(
        `CI failed on ${d.branch} (${step.failed.map((r) => r.name).join(', ')}); sent back to fix`,
      );
      break;
    }
    case 'review': {
      patch.checks = step.checks;
      patch.checkRuns = facts.checks;
      await deliveryService.update(d.id, patch, actor);
      await say(
        `Reviewing "${thread.title}" (${reviewModel()}): checks ${step.checks === 'none' ? 'none on this repo' : 'passed'}`,
      );
      const answer = await review(thread, d, facts.checks ?? []);
      const notes = {
        summary: answer.summary,
        findings: answer.findings,
        adjustments: answer.adjustments,
        unchecked: answer.unchecked,
      };
      await say(
        `Review of "${thread.title}": ${answer.verdict}. ${answer.summary}`,
        answer.verdict !== 'passed',
      );
      return (await deliveryService.update(
        d.id,
        { reviewSha: facts.head, review: answer.verdict, reviewNotes: notes },
        actor,
      )) as DeliveryRow;
    }
    case 'fix_review': {
      if (thread.core && coreGate)
        await coreGate.sendBack(thread, d, { why: 'review', notes: d.reviewNotes });
      else
        await tellThread(
          thread.id,
          [
            `Mycroft: an independent review of ${d.branch} found problems to fix before it is delivered.`,
            d.reviewNotes?.summary ?? '',
            ...(d.reviewNotes ? findingLines(d.reviewNotes) : []),
            'Fix the blockers, commit, and report_result again. If a finding is wrong, say why in your report and change nothing: the operator decides. Do not push: Mycroft pushes and checks again.',
          ].join('\n'),
          actor,
          { kind: 'result', asked: true },
        );
      patch.rounds = d.rounds + 1;
      await say(`Sent "${thread.title}" back with the review's findings`);
      break;
    }
    case 'fix_conflict': {
      // Only a thread the core speaks for comes here (factsOf reads whether a
      // pull request can merge for no other): a fresh piece of work brings
      // the branch up to date, and the operator is told in one line.
      await coreGate?.sendBack(thread, d, {
        why: 'merge',
        conflict: true,
        detail: `GitHub reports pull request #${d.prNumber ?? facts.pr?.number} as conflicting with ${d.base}.`,
      });
      patch.headSha = facts.head;
      patch.rounds = (d.stage === 'delivered' ? 0 : d.rounds) + 1;
      patch.reason = CONFLICT_FIX;
      patch.deliveredAt = null;
      await say(
        `Pull request #${d.prNumber ?? facts.pr?.number} conflicts with ${d.base}; a piece of work brings ${d.branch} up to date`,
      );
      break;
    }
    case 'ask_operator': {
      patch.reason = step.why;
      const after = (await deliveryService.update(d.id, patch, actor)) as DeliveryRow;
      await say(`Asked the operator about "${thread.title}": ${step.why}`, true);
      await askOperator(thread, after, step.why, actor);
      return after;
    }
    case 'delivered': {
      patch.deliveredAt = new Date();
      // Merged is said only of a branch whose pull request GitHub says is merged.
      patch.reason = step.how === 'merged' ? `${MERGED_INTO}${d.base}` : null;
      const after = (await deliveryService.update(d.id, patch, actor)) as DeliveryRow;
      const line = deliveredLine(after);
      await say(`Delivered "${thread.title}": ${line}`);
      await pack(
        thread,
        'result',
        `Delivered: ${line}`,
        {
          branch: d.branch,
          ...(after.prNumber && after.prUrl
            ? { pr: { number: after.prNumber, url: after.prUrl } }
            : {}),
          ...(after.checkRuns?.length
            ? {
                checks: after.checkRuns.map((r) => ({
                  name: r.name,
                  state: r.state,
                  ...(r.url ? { url: r.url } : {}),
                })),
              }
            : {}),
          ...(after.reviewNotes?.findings.length
            ? { findings: findingLines(after.reviewNotes).map((l) => l.replace(/^- /, '')) }
            : {}),
        },
        actor,
      );
      if (thread.core) coreGate?.moved(thread, after, 'delivered');
      return after;
    }
    case 'nothing':
      return d;
  }
  const after = (await deliveryService.update(d.id, patch, actor)) as DeliveryRow;
  if (step.do === 'open_pr' && thread.core) coreGate?.moved(thread, after, 'opened');
  return after;
}

/** Find or start the gate's record for one branch. */
async function recordFor(
  thread: ThreadRow,
  w: WorktreeRow,
  actor: Actor,
): Promise<DeliveryRow | null> {
  const found = await deliveryService.findForBranch(thread.id, w.branch, w.tree);
  if (found) return found as DeliveryRow;
  const base = (await baseOf(w.tree)).replace(/^origin\//, '');
  if (base === 'HEAD') return null;
  return (await deliveryService.create(
    {
      thread_id: thread.id,
      repo: w.name,
      tree: w.tree,
      branch: w.branch,
      base,
      stage: 'built',
      headSha: null,
      prNumber: null,
      prUrl: null,
      checks: null,
      checkRuns: null,
      reviewSha: null,
      review: null,
      reviewNotes: null,
      rounds: 0,
      reason: null,
      deliveredAt: null,
      pushedAt: null,
    },
    actor,
  )) as DeliveryRow;
}

export type GateOutcome = 'none' | 'moving' | 'delivered';

/**
 * Finished work in a repo whose remote is not on GitHub, in a thread the core
 * speaks for. There is no pull request, check or review to take it through,
 * and the gate used to say nothing at all about such a repo: its facts could
 * not be read, so its work sat with nobody holding it. The branch is pushed
 * to the remote it has, and the operator is asked what is to count as
 * delivered. Asked once for the work as it stands; new commits ask again.
 */
async function pushOnly(
  thread: ThreadRow,
  w: WorktreeRow,
  d: DeliveryRow | null,
  remote: string,
  actor: Actor,
): Promise<GateOutcome> {
  const head = await git(w.tree, 'rev-parse', 'HEAD');
  const ahead = Number(await git(w.tree, 'rev-list', '--count', `${w.baseSha}..HEAD`)) || 0;
  if (!head || ahead === 0) return 'none';
  const row = d ?? (await recordFor(thread, w, actor));
  if (!row) return 'none';
  if (row.headSha === head && (row.stage === 'stuck' || row.stage === 'delivered'))
    return row.stage === 'delivered' ? 'delivered' : 'moving';
  const pushed = (await git(w.tree, 'push', '--quiet', 'origin', w.branch)) !== null;
  const why = pushed
    ? `its remote (${remote}) is not on GitHub, so the branch ${w.branch} is pushed there, and no pull request, checks or review can be made for it`
    : `its remote (${remote}) is not on GitHub, and pushing the branch ${w.branch} to it failed`;
  const stuck = (await deliveryService.update(
    row.id,
    {
      stage: 'stuck',
      headSha: head,
      reason: why,
      deliveredAt: null,
      ...(pushed ? { pushedAt: new Date() } : {}),
    },
    actor,
  )) as DeliveryRow;
  await noteOwn({
    kind: 'delivery',
    thread_id: thread.id,
    summary: `${pushed ? 'Pushed' : 'Could not push'} ${w.branch} of ${w.name} (${head.slice(0, 7)}) to a remote that is not on GitHub; the operator is asked`,
    failed: !pushed,
  });
  await askOperator(thread, stuck, why, actor);
  return 'moving';
}

/**
 * Finished work in a repo with no remote, in a thread the core speaks for
 * (the "remote" of Mycroft's clone is then the operator's own checkout, and
 * nothing is ever pushed into a checkout of theirs). There is nowhere to push
 * it, so the gate used to say nothing of it and the thread was never handed
 * over. The work is recorded as gone as far as it can: committed here, with
 * why. The operator is told once, and the handover says so again.
 */
async function localOnly(
  thread: ThreadRow,
  w: WorktreeRow,
  d: DeliveryRow | null,
  actor: Actor,
): Promise<GateOutcome> {
  const head = await git(w.tree, 'rev-parse', 'HEAD');
  const ahead = Number(await git(w.tree, 'rev-list', '--count', `${w.baseSha}..HEAD`)) || 0;
  const loose = ((await git(w.tree, 'status', '--porcelain')) ?? '').split('\n').filter(Boolean);
  if (!head || (ahead === 0 && loose.length === 0)) return 'none';
  const row = d ?? (await recordFor(thread, w, actor));
  if (!row) return 'none';
  if (loose.length > 0) {
    // Left uncommitted: it goes back to be committed, as in any repo, a
    // bounded number of times; after that what is committed is what stands.
    if (row.rounds < MAX_ROUNDS && coreGate) {
      await deliveryService.update(
        row.id,
        { stage: 'built', headSha: head, rounds: row.rounds + 1, reason: null },
        actor,
      );
      await coreGate.sendBack(thread, row, { why: 'uncommitted', files: loose });
      return 'moving';
    }
    if (ahead === 0) return 'none';
  }
  if (row.stage === 'delivered' && row.headSha === head) return 'delivered';
  const after = (await deliveryService.update(
    row.id,
    { stage: 'delivered', headSha: head, reason: NOWHERE, deliveredAt: new Date() },
    actor,
  )) as DeliveryRow;
  await noteOwn({
    kind: 'delivery',
    thread_id: thread.id,
    summary: `${w.name} has no remote: ${w.branch} (${head.slice(0, 7)}) is committed in ${w.tree} and there is nowhere to push it`,
  });
  coreGate?.moved(thread, after, 'local');
  return 'delivered';
}

/**
 * A delivery that is over, with its pull request open, whose branch the merge
 * relay finds in conflict with its base. Nothing else looks at such a branch
 * again, so the conflict used to be found only when the operator chose to
 * merge and the merge failed. GitHub is asked; when it too calls the pull
 * request conflicting, the branch is sent to be brought up to date (or, with
 * the rounds spent, the operator is asked). Anything else leaves it delivered.
 */
async function conflictOfDelivered(
  thread: ThreadRow,
  w: WorktreeRow,
  d: DeliveryRow,
  actor: Actor,
): Promise<GateOutcome> {
  const slug = await slugOf(w.tree);
  if (!slug || !coreGate) return 'delivered';
  const facts = await factsOf(w.tree, slug, w.branch, w.baseSha, d, {
    held: await coreGate.held(thread),
  });
  // Only the pull request as it stands on GitHub: work changed here since goes through a look of its own.
  if (facts?.mergeable !== 'conflict') return 'delivered';
  if (facts.uncommitted > 0 || facts.remoteHead !== facts.head) return 'delivered';
  const step = nextStep(facts);
  if (step.do !== 'fix_conflict' && step.do !== 'ask_operator') return 'delivered';
  await take(step, facts, thread, d, actor);
  return 'moving';
}

/** Whether a branch holds no work at all: no commit beyond its base, and nothing uncommitted. */
async function holdsNothing(w: WorktreeRow): Promise<boolean> {
  const count = await git(w.tree, 'rev-list', '--count', `${w.baseSha}..HEAD`);
  const status = await git(w.tree, 'status', '--porcelain');
  return count !== null && Number(count) === 0 && status === '';
}

/**
 * The work a delivery was for is no longer in its branch (thread 420,
 * 2026-12-30: the operator had the work deleted, and was asked about its
 * closed pull request again every minute): the record is closed, and the
 * question about it is taken back.
 */
async function gone(thread: ThreadRow, d: DeliveryRow, actor: Actor): Promise<void> {
  if (isLeft(d.reason)) return;
  await deliveryService.update(d.id, { stage: 'stuck', reason: GONE }, actor);
  await noteOwn({
    kind: 'delivery',
    thread_id: thread.id,
    summary: `${d.repo}: ${d.branch} holds no work any more, so its delivery is closed`,
    detail: { branch: d.branch },
  });
}

/** Move one branch as far as it will go now. */
async function moveBranch(
  thread: ThreadRow,
  w: WorktreeRow,
  how: 'finished' | 'watch',
  actor: Actor,
): Promise<GateOutcome> {
  if (!existsSync(w.tree)) return 'none';
  let d =
    ((await deliveryService.findForBranch(thread.id, w.branch, w.tree)) as
      | DeliveryRow
      | undefined) ?? null;
  const remote = await git(w.tree, 'remote', 'get-url', 'origin');
  if (thread.core) {
    const where = remoteKind(
      remote,
      (await projectFolderService.findAll()).map((f) => f.path),
    );
    if (where === 'none') return localOnly(thread, w, d, actor);
    // Delivered, then worked on again: the new commits go through the gate afresh.
    if (d?.stage === 'delivered' && deliveredAt(d, await git(w.tree, 'rev-parse', 'HEAD'))) {
      // Delivered with its pull request still open, and the merge relay now
      // finds the branch in conflict with its base: GitHub is asked, and a
      // pull request it calls conflicting is put right without the operator.
      // Work they took as it stood is left as they took it.
      if (
        how === 'watch' &&
        where === 'github' &&
        w.conflicts !== null &&
        d.prNumber !== null &&
        !isMerged(d) &&
        d.reason !== TAKEN_AS_IS
      )
        return conflictOfDelivered(thread, w, d, actor);
      return 'delivered';
    }
    if (where === 'elsewhere' && remote) return pushOnly(thread, w, d, remote, actor);
  }
  const slug = await slugOf(w.tree);
  if (!slug) return 'none';
  // Delivered, then worked on again: the new commits go through the gate afresh.
  if (d?.stage === 'delivered' && deliveredAt(d, await git(w.tree, 'rev-parse', 'HEAD')))
    return 'delivered';
  // In a thread the core speaks for the gate looks again and again (the
  // stalled check): work that waits on the operator's answer is left waiting.
  if (thread.core && how === 'watch' && d?.stage === 'stuck') {
    // Unless the work it asks about is gone from the branch: then it is over.
    if (!isLeft(d.reason) && (await holdsNothing(w))) {
      await gone(thread, d, actor);
      return 'none';
    }
    return 'moving';
  }
  // The session finished again after the operator was asked: their answer
  // reached it, so its rounds start over.
  if (d && how === 'finished' && (d.stage === 'stuck' || d.stage === 'delivered'))
    d = (await deliveryService.update(
      d.id,
      { stage: 'built', rounds: 0, reason: null, deliveredAt: null },
      actor,
    )) as DeliveryRow;
  for (let i = 0; i < MOST_STEPS; i++) {
    const facts = await factsOf(
      w.tree,
      slug,
      w.branch,
      w.baseSha,
      d,
      thread.core && coreGate ? { held: await coreGate.held(thread) } : undefined,
    );
    if (!facts) return 'moving';
    const step = nextStep(facts);
    if (step.do === 'nothing') {
      // A record still open for a branch that holds no work any more is over.
      if (d && d.stage !== 'delivered' && facts.ahead === 0 && facts.uncommitted === 0)
        await gone(thread, d, actor);
      return 'none';
    }
    if (!d) d = await recordFor(thread, w, actor);
    if (!d) return 'none';
    d = await take(step, facts, thread, d, actor);
    if (d.stage === 'delivered') return 'delivered';
    // Waiting on someone else: CI, the session, or the operator.
    if (
      [
        'wait_checks',
        'commit_first',
        'fix_checks',
        'fix_review',
        'fix_conflict',
        'ask_operator',
      ].includes(step.do)
    )
      return 'moving';
    if (d.stage === 'stuck') return 'moving';
  }
  return 'moving';
}

// PLACEHOLDER, not measured: how far back the watch looks for batches that
// may have come to rest. A day covers a batch left overnight; replace once
// batches show how long they really run.
const REPORT_LOOKBACK_MS = 24 * 60 * 60_000;

// One look at a thread at a time: a session finishing and the watch job can
// both arrive for the same branch.
const looking = new Map<number, Promise<GateOutcome>>();

async function lookAt(thread: ThreadRow, how: 'finished' | 'watch'): Promise<GateOutcome> {
  const before = looking.get(thread.id) ?? Promise.resolve<GateOutcome>('none');
  const next = before
    .catch(() => 'none' as GateOutcome)
    .then(async () => {
      const actor = await systemActor();
      let outcome: GateOutcome = 'none';
      for (const w of await threadWorktreeService.findForThread(thread.id)) {
        if (w.landedAt !== null || !(await applies(thread, w))) continue;
        const moved = await moveBranch(thread, w, how, actor).catch(async (error: unknown) => {
          await noteOwn({
            kind: 'delivery',
            thread_id: thread.id,
            summary: `The done gate failed on ${w.branch}: ${error instanceof Error ? error.message : String(error)}`,
            failed: true,
          });
          return 'moving' as GateOutcome;
        });
        if (moved === 'moving') outcome = 'moving';
        else if (moved === 'delivered' && outcome === 'none') outcome = 'delivered';
      }
      if (thread.core) await coreGate?.looked(thread);
      else if (outcome === 'delivered') await finished(thread, actor);
      await threadService.announce(thread.id);
      if (thread.parent_id !== null) void reportFor(thread.parent_id).catch(() => undefined);
      return outcome;
    });
  looking.set(thread.id, next);
  try {
    return await next;
  } finally {
    if (looking.get(thread.id) === next) looking.delete(thread.id);
  }
}

/**
 * Every branch of the thread is delivered: a thread split out of another is
 * closed, so its result goes back to the thread above and Mycroft (and a plan
 * step finishes); a thread at the top is told.
 */
async function finished(thread: ThreadRow, actor: Actor): Promise<void> {
  const now = await threadService.findById(thread.id);
  if (!now || now.closedAt) return;
  // The core's thread is never closed or told by the gate: it may be ready to hand over.
  if (now.core) {
    await coreGate?.looked(now);
    return;
  }
  const lines = (await deliveryService.findForThread(thread.id))
    .filter((d) => d.stage === 'delivered')
    .map((d) => `- ${d.repo}: ${deliveredLine(d as DeliveryRow)}`);
  // The operator, 2026-12-28: "if a thread's work is done it should pass the
  // result back to mycroft and then be closed". Until then only a session's
  // splits were closed; one he split out himself stayed open for good.
  if (now.owner === 'operator' && now.parent_id !== null && now.kind === 'work') {
    await closeThreadBy(now, actor, 'Mycroft, because its work was delivered');
    return;
  }
  await tellThread(
    thread.id,
    ['Mycroft: this thread’s work is delivered.', ...lines].join('\n'),
    actor,
    {
      kind: 'notice',
    },
  ).catch(() => undefined);
}

/** Whether the thread has a branch with work that goes through the gate. */
async function hasGatedWork(thread: ThreadRow): Promise<boolean> {
  for (const w of await threadWorktreeService.findForThread(thread.id)) {
    if (w.landedAt !== null || !existsSync(w.tree) || !(await applies(thread, w))) continue;
    const ahead = Number(await git(w.tree, 'rev-list', '--count', `${w.baseSha}..HEAD`)) || 0;
    const status = await git(w.tree, 'status', '--porcelain');
    if (ahead > 0 || (status ?? '') !== '') {
      const d = await deliveryService.findForBranch(thread.id, w.branch, w.tree);
      const head = await git(w.tree, 'rev-parse', 'HEAD');
      if (deliveredAt(d as DeliveryRow | undefined, head) && !status) continue;
      return true;
    }
  }
  return false;
}

// What marks a parent's delivery report among its packets: the signature of
// what it stood on follows, so the same report is not made twice.
const REPORT = 'delivery_report:';

/**
 * The delivery report for a batch: once every thread split out of this one
 * has gone as far as it can without the operator, one report on the parent
 * says what is ready to review (PR, checks, review, things to look at), what
 * needs them, and what finished with nothing to review; and the operator is
 * alerted once. Made again only when what it stands on changes.
 */
async function reportFor(parentId: number): Promise<void> {
  const parent = await threadService.findById(parentId);
  if (!parent || parent.kind !== 'work' || parent.owner === 'mycroft') return;
  // A parent gathers splits over weeks: a report covers what is still open
  // and what closed since the last report, not everything ever split from it.
  const before = await resultPacketService.findForThreads([parentId]);
  const last = before.filter((p) => p.details?.about?.startsWith(REPORT)).at(-1);
  const since = last?.createdAt.getTime() ?? 0;
  const children: ThreadRow[] = [];
  for (const c of await threadService.findChildren(parentId)) {
    if (c.kind !== 'work') continue;
    if (c.closedAt === null || c.closedAt.getTime() > since) children.push(c);
    // Closed before the last report, but its delivery has moved since (sent
    // back and stuck again, or delivered as it is).
    else if ((await deliveryService.findForThread(c.id)).some((d) => d.updatedAt.getTime() > since))
      children.push(c);
  }
  if (children.length === 0) return;
  const actor = await systemActor();
  const items = await itemsOf(children, actor);
  if (!reportDue(items)) return;
  const about = `${REPORT}${reportSignature(items)}`;
  if (before.some((p) => p.details?.about === about)) return;
  const headline = reportHeadline(parent.title, items);
  await resultPacketService.record(
    {
      thread_id: parentId,
      session_id: null,
      kind: items.some((i) => classify(i) === 'needs_you') ? 'needs_decision' : 'result',
      source: 'code',
      summary: headline,
      body: reportText(parent.title, items),
      details: { about },
    },
    actor,
  );
  await noteOwn({
    kind: 'delivery',
    thread_id: parentId,
    summary: `Delivery report on "${parent.title}": ${headline}`,
  });
  // What needs the operator is asked once, here, by the report's numbers.
  const stuck = numbered(items).filter(
    (r) =>
      r.cls === 'needs_you' &&
      r.item.deliveries.some((d) => d.stage === 'stuck' && !isLeft(d.reason)),
  );
  if (stuck.length > 0) await askSettle(parent, stuck, actor);
  // What is delivered is asked about once too: merge it and deploy it to test.
  const ready = numbered(items).filter(
    (r) => r.cls === 'delivered' && r.item.deliveries.some((d) => d.prNumber && d.review !== null),
  );
  if (ready.length > 0) await askRelease(parent, ready, actor);
  if (stuck.length === 0)
    await alerts
      .send({ kind: 'work', title: `Ready for you: ${parent.title}`, body: headline })
      .catch(() => undefined);
  await threadService.announce(parentId);
}

/**
 * A branch of the thread is on its repo's default branch, whoever merged it
 * (the operator on GitHub, Mycroft's release, another session): its delivery
 * is done, and once nothing else of the thread waits, so is the thread.
 * Thread 205, 2026-12-28: 212, 224 and 225 were merged by hand and seen to
 * land, but their deliveries stayed stuck and their plan steps "working".
 */
async function landed(
  thread: ThreadRow,
  row: { branch: string; tree: string },
  actor: Actor,
): Promise<boolean> {
  const branch = row.branch;
  const now = await threadService.findById(thread.id);
  if (!now || now.closedAt) return false;
  let moved = false;
  // By repo as well: a thread has one branch name in every repo it works in.
  for (const d of (await deliveryService.findForThread(thread.id)) as DeliveryRow[])
    if (d.branch === branch && d.tree === row.tree && d.stage !== 'delivered') {
      await deliveryService.update(
        d.id,
        { stage: 'delivered', deliveredAt: new Date(), reason: `${MERGED_INTO}${d.base}` },
        actor,
      );
      moved = true;
    } else if (d.branch === branch && !d.reason?.startsWith(MERGED_INTO))
      // Already over, and now merged: its record says so, so what is said of it stays true.
      await deliveryService.update(d.id, { reason: `${MERGED_INTO}${d.base}` }, actor);
  if (moved)
    await noteOwn({
      kind: 'delivery',
      thread_id: thread.id,
      summary: `"${thread.title}": ${branch} is merged, so its delivery is done.`,
    });
  if (await hasGatedWork(now)) return false;
  await finished(now, actor);
  return true;
}

onLanded((thread, row, actor) => landed(thread, row, actor).then(() => undefined));

/**
 * Where each repo a thread changed stands at the gate: whether it holds work
 * that is not delivered as the branch now is, and its delivery so far. A repo
 * with no remote has nowhere to be delivered to: in a thread the core speaks
 * for it is still here (its work is recorded as committed on this machine,
 * moveBranch); in any other thread it is left out.
 */
async function standing(
  thread: ThreadRow,
): Promise<{ repo: string; tree: string; undelivered: boolean; delivery: DeliveryRow | null }[]> {
  const out: Awaited<ReturnType<typeof standing>> = [];
  for (const w of await threadWorktreeService.findForThread(thread.id)) {
    if (w.landedAt !== null || !existsSync(w.tree)) continue;
    if (!thread.core && !(await slugOf(w.tree))) continue;
    const ahead = Number(await git(w.tree, 'rev-list', '--count', `${w.baseSha}..HEAD`)) || 0;
    const dirty = ((await git(w.tree, 'status', '--porcelain')) ?? '') !== '';
    const head = await git(w.tree, 'rev-parse', 'HEAD');
    const d =
      ((await deliveryService.findForBranch(thread.id, w.branch, w.tree)) as
        | DeliveryRow
        | undefined) ?? null;
    out.push({
      repo: w.name,
      tree: w.tree,
      undelivered: (ahead > 0 || dirty) && !(deliveredAt(d, head) && !dirty),
      delivery: d,
    });
  }
  return out;
}

export const deliveryGateService = {
  /** A thread's branch was merged: finish its delivery, and the thread when nothing else waits. */
  landed,
  /** Look at a thread's branches now (a session finished, or the operator asked). */
  look: (thread: ThreadRow) => lookAt(thread, 'finished'),
  /** Look at a thread's branches again, changing nothing that waits on the operator. */
  lookAgain: (thread: ThreadRow) => lookAt(thread, 'watch'),
  /**
   * Close the deliveries that wait on the operator for a branch that holds no
   * work any more. Reads only the folders, so it can run at every check.
   * Returns how many were closed.
   */
  async closeEmpty(thread: ThreadRow): Promise<number> {
    let closed = 0;
    for (const w of await threadWorktreeService.findForThread(thread.id)) {
      if (!existsSync(w.tree)) continue;
      const d = (await deliveryService.findForBranch(thread.id, w.branch, w.tree)) as
        | DeliveryRow
        | undefined;
      if (d?.stage !== 'stuck' || isLeft(d.reason) || !(await holdsNothing(w))) continue;
      await gone(thread, d, await systemActor());
      closed += 1;
    }
    return closed;
  },
  /** Whether a look at the thread is under way right now. */
  isLooking: (threadId: number): boolean => looking.has(threadId),
  /** Where each repo a thread changed stands at the gate. */
  standing,
  /** Carry out the operator's answer on a thread's built work: send it back, take it as delivered, or leave it. */
  settle: (
    threadId: number,
    how: 'send_back' | 'deliver' | 'look' | 'hold',
    typed: string | undefined,
    actor: Actor,
  ): Promise<string> => settle({ how, items: [{ n: 1, thread_id: threadId }] }, typed, actor),
  /** Merge a thread's delivered pull requests, deploying nothing. Returns what was done, in words. */
  merge: (threadId: number, actor: Actor, only?: number[]): Promise<string> =>
    release(
      { how: 'merge', items: [{ n: 1, thread_id: threadId }], ...(only ? { only } : {}) },
      undefined,
      actor,
    ),
  /** Move on every branch waiting for CI. Run by the watch job. */
  async watch(): Promise<{ looked: number }> {
    const rows = await deliveryService.findAtStages(['checks_running', 'pushed']);
    const threads = new Set(rows.map((r) => r.thread_id));
    // A thread the core speaks for whose delivered pull request is still open
    // and whose branch the merge relay finds in conflict with its base is
    // looked at too (moveBranch asks GitHub, and has the conflict put right).
    for (const record of await mergeConflictService.findOpenAgainstMain()) {
      if (threads.has(record.thread_id)) continue;
      const thread = await threadService.findById(record.thread_id);
      if (!thread?.core || thread.closedAt) continue;
      const waits = ((await deliveryService.findForThread(thread.id)) as DeliveryRow[]).some(
        (d) =>
          d.branch === record.branch &&
          d.stage === 'delivered' &&
          d.prNumber !== null &&
          !isMerged(d),
      );
      if (waits) threads.add(thread.id);
    }
    for (const id of threads) {
      const thread = await threadService.findById(id);
      if (thread && !thread.closedAt) await lookAt(thread, 'watch').catch(() => undefined);
    }
    // A batch can come to rest without the gate moving (a split's session
    // asks the operator something, or one finishes with nothing to deliver):
    // the parents of work that moved in the last day are looked at too.
    const since = Date.now() - REPORT_LOOKBACK_MS;
    const recent = await deliveryService.findAtStages(['delivered', 'stuck']);
    const parents = new Set<number>();
    for (const row of recent.filter((r) => r.updatedAt.getTime() >= since)) {
      const thread = await threadService.findById(row.thread_id);
      if (thread?.parent_id != null) parents.add(thread.parent_id);
    }
    for (const id of parents) await reportFor(id).catch(() => undefined);
    // A thread split out of another whose branches have all landed, but which
    // is still open: landed before Mycroft acted on landing, or its last
    // branch landed while it still had work in another repo. Finished now.
    const done = new Set<number>();
    for (const w of await threadWorktreeService.findLanded()) {
      if (done.has(w.thread_id)) continue;
      const thread = await threadService.findById(w.thread_id);
      if (!thread || thread.closedAt || thread.parent_id === null || thread.kind !== 'work')
        continue;
      done.add(w.thread_id);
      const actor = await systemActor();
      await landed(thread, w, actor).catch(() => false);
    }
    return { looked: threads.size };
  },
  hasGatedWork,
};

// A session's split finished: it is not closed while its branch goes through
// the gate. The gate closes it once delivered (finished above).
holdCloseWhile(async (thread) => {
  if (!(await hasGatedWork(thread))) return false;
  void lookAt(thread, 'finished').catch(() => undefined);
  return true;
});

// Any other thread (the operator's own, or one they took from a suggestion) is
// never closed by Mycroft, but its work is delivered the same way: when its
// session reports a result and its turn ends with a branch holding work.
// (Such a session goes idle at its turn's end and is not put to sleep, so the
// turn's end is the signal, not sleep: trial thread 360, 2026-12-27.)
agentSessionService.onStoppedWorking((threadId) => {
  if (threadId === null) return;
  void (async () => {
    const thread = await threadService.findById(threadId);
    if (!thread || thread.closedAt || thread.kind !== 'work') return;
    if (thread.owner === 'operator' && thread.splitBy === 'session') return;
    // The newest report a session made: a packet Mycroft wrote itself (a
    // delivery report on this thread) is not the session finishing.
    const latest = (await resultPacketService.findForThreads([thread.id], ['result']))
      .filter((p) => p.source === 'agent')
      .at(-1);
    if (!latest) return;
    // Only a report made since the gate last looked at this thread.
    const deliveries = await deliveryService.findForThread(thread.id);
    const lastLook = Math.max(0, ...deliveries.map((d) => d.updatedAt.getTime()));
    if (latest.createdAt.getTime() <= lastLook) return;
    if (await hasGatedWork(thread)) await lookAt(thread, 'finished');
  })().catch(() => undefined);
});

// A session told Mycroft itself, in a message, that its work is finished
// ("ready to merge: …") and reported no result: nothing read the message, and
// the session waited on Mycroft for good (2026-12-29). In a thread with a
// session of its own, such a message is the session finishing: the gate looks
// at the thread now. The same words sent again start nothing more. (A worker
// of the core's is answered by the core: core/core.service.ts.)
bridgeService.onToldMycroft(async (session, message) => {
  if (session.thread_id === null || !saysReady(message.text)) return;
  const thread = await threadService.findById(session.thread_id);
  if (!thread || thread.closedAt || thread.core || thread.kind !== 'work') return;
  const key = messageKey(message.text);
  const before = await busMessageService.findOfKindFrom([session.id], 'message');
  if (before.some((m) => m.id < message.id && messageKey(m.body) === key)) return;
  if (await hasGatedWork(thread)) await lookAt(thread, 'finished');
});

// A thread split out of a batch closed by some other way than the gate (it
// had nothing to deliver, or the operator closed it): the batch may be at rest.
onThreadClosed(async (closed) => {
  if (closed.parent_id !== null) void reportFor(closed.parent_id).catch(() => undefined);
});

// ---- Step 3: from delivered to deployed -------------------------------------
//
// The operator, 2026-12-27: review what is delivered, say go ahead, and
// Mycroft merges it, tests it together, asks about test, deploys and checks it
// there, then asks about production. One decision per batch, by number, and
// Mycroft deploys everything that is ready at once (deployments.service joins
// a deploy of the same ref that is already waiting).

const isRelease = (q: { options: unknown }) =>
  (q.options as { action?: { do?: string } }[]).some((o) => o.action?.do === 'release_batch');

/** Ask once, in the batch's parent, whether to merge what is delivered and deploy it to test. */
async function askRelease(
  where: ThreadRow,
  pieces: { n: number; item: ReportItem }[],
  actor: Actor,
): Promise<void> {
  for (const q of await operatorQuestionService.findOpenForThread(where.id))
    if (isRelease(q))
      await operatorQuestionService.update(
        q.id,
        { status: 'withdrawn', outcome: 'A newer question replaced it.' },
        actor,
      );
  const items = pieces.map((p) => ({ n: p.n, thread_id: p.item.thread_id }));
  const one = pieces.length === 1;
  await operatorQuestionService.create(
    {
      session_id: null,
      thread_id: where.id,
      question: [
        one
          ? 'This is delivered and ready to merge:'
          : `${pieces.length} pieces are delivered and ready to merge:`,
        ...pieces.map(
          (p) =>
            `${p.n}. ${p.item.title}: ${p.item.deliveries
              .filter((d) => d.prNumber)
              .map((d) => `${d.repo} #${d.prNumber}`)
              .join(', ')}`,
        ),
        '',
        one
          ? 'Choose below.'
          : 'Choose below for all of them, or by number: "2: hold" keeps piece 2 back.',
      ].join('\n'),
      options: [
        {
          label: 'Merge and deploy to test',
          detail:
            'Mycroft merges the pull requests, waits for the checks on the merged code, deploys each repo to test once, checks its health, then asks you about production.',
          action: { do: 'release_batch', how: 'merge_deploy', items },
        },
        {
          label: 'Merge, do not deploy yet',
          detail: 'The pull requests are merged; nothing is deployed.',
          action: { do: 'release_batch', how: 'merge', items },
        },
        {
          label: 'Not yet',
          detail: 'Nothing is merged; it waits for you.',
          action: { do: 'release_batch', how: 'look', items },
        },
      ],
      recommended: '1',
      blocking: false,
      status: 'open',
      answer: null,
      answeredAt: null,
      outcome: null,
    },
    actor,
  );
}

/** Merge the batch's delivered pull requests, and deploy what was merged to test. */
async function release(
  action: {
    how: 'merge_deploy' | 'merge' | 'look';
    items: { n: number; thread_id: number }[];
    /** Only these deliveries, by id; absent for every delivery of the threads. */
    only?: number[];
  },
  typed: string | undefined,
  actor: Actor,
): Promise<string> {
  if (action.how === 'look' && !typed) return 'Nothing was merged; it waits for you.';
  const { all, each } = splitAnswer(
    typed ?? '',
    action.items.map((i) => i.n),
  );
  const said: string[] = [];
  const merged = new Map<string, { base: string; thread_id: number }>();
  let parent: number | null = null;
  for (const { n, thread_id } of action.items) {
    const thread = await threadService.findById(thread_id);
    if (!thread) continue;
    parent ??= thread.parent_id ?? thread.id;
    const note = each.get(n) ?? all;
    if (noteMeans(note) === 'hold' || (action.how === 'look' && !each.has(n))) {
      said.push(`${n} held`);
      continue;
    }
    for (const d of (await deliveryService.findForThread(thread_id)) as DeliveryRow[]) {
      if (action.only && !action.only.includes(d.id)) continue;
      // A repo with no pull request has nothing to merge, and is said so: a
      // "merge it" that passed over it in silence read as if it were merged.
      if (thread.core && d.stage === 'delivered' && !d.prNumber)
        said.push(
          `${d.repo} has no pull request, so nothing of it was merged (${standingLine(d)})`,
        );
      if (d.stage !== 'delivered' || !d.prNumber) continue;
      const slug = await slugOf(d.tree);
      if (!slug) continue;
      const out = await gh(d.tree, ['pr', 'merge', String(d.prNumber), '-R', slug, '--merge']);
      const state = await gh(d.tree, [
        'pr',
        'view',
        String(d.prNumber),
        '-R',
        slug,
        '--json',
        'state',
        '--jq',
        '.state',
      ]);
      if (state?.trim() === 'MERGED') {
        await deliveryService.update(d.id, { reason: `${MERGED_INTO}${d.base}` }, actor);
        merged.set(slug, { base: d.base, thread_id: parent });
        said.push(
          thread.core
            ? `merged ${d.repo} pull request #${d.prNumber} into ${d.base}`
            : `${n} merged (${d.repo} #${d.prNumber})`,
        );
        continue;
      }
      // Most often a conflict with work merged before it: its session brings
      // the branch up to date and the gate takes it round again.
      if (thread.core && coreGate) {
        await coreGate.sendBack(thread, d, { why: 'merge', detail: (out ?? '').slice(0, 500) });
        await deliveryService.update(d.id, { stage: 'built', rounds: 0, reason: null }, actor);
        said.push(
          `${d.repo} #${d.prNumber} could not be merged, and a piece of work was started to bring it up to date`,
        );
        continue;
      }
      await tellThread(
        thread_id,
        `Mycroft: pull request #${d.prNumber} could not be merged into ${d.base}${out ? `: ${out.slice(0, 500)}` : ''}. Bring your branch up to date with ${d.base} (merge it in), resolve any conflicts, run the checks, commit, and report_result again. Do not push: Mycroft pushes and checks again.`,
        actor,
        { kind: 'result', asked: true },
      );
      await deliveryService.update(d.id, { stage: 'built', rounds: 0, reason: null }, actor);
      said.push(`${n} could not be merged and went back to its session`);
    }
  }
  if (action.how === 'merge_deploy' && parent !== null)
    for (const [slug, { base, thread_id }] of merged) {
      const targets = await deploymentsService.targetsForRepo(slug, 'test');
      if (targets.length === 0) {
        said.push(`no test target is set up for ${slug}, so it was not deployed`);
        continue;
      }
      for (const target of targets) {
        const d = await deploymentsService.deployFor(
          target.id,
          base,
          { thread_id, reason: `The batch's merged work (${slug} ${base}).` },
          actor,
        );
        if (d)
          said.push(`${d.joined ? 'joined' : 'started'} deployment #${d.id} of ${slug} to test`);
      }
    }
  if (parent !== null) await threadService.announce(parent);
  return said.length > 0
    ? `Done: ${said.join('; ')}.${action.how === 'merge_deploy' && merged.size > 0 ? ' I will tell you when test is deployed, then ask about production.' : ''}`
    : 'None of those pieces had a pull request ready to merge.';
}

/** Once test is deployed and healthy, ask about production, in the thread it was for. */
async function afterDeploy(
  deployment: { id: number; ref: string; state: string; thread_id: number | null },
  target: { id: number; name: string; project_id: number },
  summary: string,
): Promise<void> {
  if (deployment.thread_id === null) return;
  const actor = await systemActor();
  const thread = await threadService.findById(deployment.thread_id);
  if (!thread) return;
  await noteOwn({
    kind: 'delivery',
    thread_id: thread.id,
    summary,
    failed: deployment.state !== 'done',
  });
  if (deployment.state !== 'done') return;
  const repo = await deploymentsService.repoSlugOf(target.project_id);
  const prod = repo ? await deploymentsService.targetsForRepo(repo, 'production') : [];
  const fromTest = (await deploymentsService.targetsForRepo(repo ?? '', 'test')).some(
    (t) => t.id === target.id,
  );
  if (!fromTest || prod.length === 0) return;
  await operatorQuestionService.create(
    {
      session_id: null,
      thread_id: thread.id,
      question: `${summary} Its checks passed and it answers its health check on test. Deploy ${deployment.ref} of ${repo} to production?`,
      options: [
        {
          label: 'Deploy to production',
          detail: prod.map((t) => t.name).join(', '),
          action: {
            do: 'deploy_to',
            target_ids: prod.map((t) => t.id),
            ref: deployment.ref,
            thread_id: thread.id,
          },
        },
        { label: 'Not yet', detail: 'Nothing is deployed; ask again when you are ready.' },
      ],
      recommended: null,
      blocking: false,
      status: 'open',
      answer: null,
      answeredAt: null,
      outcome: null,
    },
    actor,
  );
  await alerts
    .send({ kind: 'deploy', title: `Ready for production: ${thread.title}`, body: summary })
    .catch(() => undefined);
  await threadService.announce(thread.id);
}

// The "ready for you" question of a thread the core speaks for is the core's
// to carry out (core/deliver.service.ts): it says in the thread what it did.
type CoreRelease = (
  action: Extract<QuestionAction, { do: 'release_batch' }>,
  typed: string | undefined,
  actor: Actor,
) => Promise<string>;
let coreRelease: CoreRelease | null = null;
export function onCoreRelease(handler: CoreRelease): void {
  coreRelease = handler;
}
onQuestionAction('release_batch', (action, typed, actor) =>
  action.core && coreRelease ? coreRelease(action, typed, actor) : release(action, typed, actor),
);
onQuestionAction('deploy_to', async (action, _typed, actor) => {
  const said: string[] = [];
  for (const id of action.target_ids) {
    const d = await deploymentsService.deployFor(
      id,
      action.ref,
      { thread_id: action.thread_id, reason: 'The operator said to deploy it.' },
      actor,
    );
    if (d) said.push(`${d.joined ? 'joined' : 'started'} deployment #${d.id}`);
  }
  return said.length > 0
    ? `Done: ${said.join('; ')}. I will tell you when it is deployed.`
    : 'There was nothing to deploy to.';
});
onDeploymentFinished(afterDeploy);
