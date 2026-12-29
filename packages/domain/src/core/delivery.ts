import type { DeliveryReviewNotes } from '@app/shared/delivery/delivery.constants.js';
import type { Delivery } from '@app/shared/delivery/delivery.schemas.js';
import { deliveredLine, HELD, type SendBack } from '../threads/doneGate.js';

// Delivery for a thread Mycroft's core speaks for, as rules over facts. The
// gate itself is the one every thread's work goes through (threads/doneGate.ts
// and threads/delivery.service.ts): push, pull request, checks, independent
// review. What differs for the core is here: when the gate may take a repo's
// work (no piece is at it), what a send-back becomes (a fresh piece of work,
// never a message to a session), how a delivery reads in the account of where
// things stand, and when the whole thread is handed to the operator ("ready
// for you"). Pure: the rows are handed in. The effects are deliver.service.ts.

export type DeliveryFacts = Pick<
  Delivery,
  | 'id'
  | 'repo'
  | 'branch'
  | 'base'
  | 'tree'
  | 'stage'
  | 'prNumber'
  | 'prUrl'
  | 'checks'
  | 'checkRuns'
  | 'review'
  | 'reviewNotes'
  | 'reason'
>;

/** A delivery Mycroft is still moving: not delivered, and not waiting on the operator. */
export const inMotion = (d: { stage: string }): boolean =>
  d.stage !== 'delivered' && d.stage !== 'stuck';

/** A delivery that is over: delivered, or left as it is by the operator. */
export const isSettled = (d: { stage: string; reason: string | null }): boolean =>
  d.stage === 'delivered' || (d.stage === 'stuck' && d.reason === HELD);

/** One piece of a thread's work, as far as the gate asks. */
export interface RestItem {
  state: string;
  /** The repos of the thread it touches, by name; none for a scratch piece (order.ts, touchedRepos). */
  repos: readonly string[];
  /** A start of it is in hand right now. */
  starting: boolean;
  /** When it came to rest; null while it has not. */
  finishedAt: Date | null;
}

/**
 * Whether one repo of the thread is at rest, so the gate may take what is in
 * it. Pieces that touch a repo share the thread's one worktree of it
 * (sequence.ts), so any one of them under way, still to start, held part way
 * or stopped on a question means its branch is not finished. Pieces that
 * touch only other repos, or none, say nothing about this one: a thread's
 * second repo is delivered when its own pieces are done, whatever is still
 * going on in the first.
 *
 * A repo no piece named (a worker changed it all the same) is judged by every
 * piece that touches any repo: the careful reading.
 */
export function atRest(items: readonly RestItem[], repo: string): boolean {
  const named = items.filter((i) => i.repos.includes(repo));
  const inRepo = named.length > 0 ? named : items.filter((i) => i.repos.length > 0);
  if (
    inRepo.some(
      (i) =>
        i.starting ||
        i.state === 'working' ||
        i.state === 'waiting' ||
        i.state === 'held' ||
        i.state === 'needs_operator',
    )
  )
    return false;
  // What the branch holds is finished work only when the piece that was last
  // at it finished. One that was stopped or failed left it part way (a
  // stopped piece's changes are kept in a commit on the branch), and that is
  // not delivered: the operator has been told, and says what comes next.
  const last = inRepo
    .filter((i) => i.finishedAt !== null)
    .sort((a, b) => (b.finishedAt?.getTime() ?? 0) - (a.finishedAt?.getTime() ?? 0))[0];
  return last?.state === 'done';
}

/** A folder in a thread's folder that holds a git repo, as the scan found it. */
export interface FoundRepo {
  /** The folder. */
  path: string;
  /** Where its git data is kept (git's common dir), resolved to a full path. */
  gitDir: string | null;
}

/**
 * The repos in a thread's folder that Mycroft did not provide. Every repo
 * Mycroft brings in is a worktree of its own clone, so its git data is under
 * Mycroft's repos root; one whose git data is anywhere else was cloned or
 * made by a worker. Nothing knows its branch or where it would be pushed, so
 * work there cannot be delivered, and the operator is told so.
 */
export function strayRepos(found: readonly FoundRepo[], reposRoot: string): string[] {
  const root = reposRoot.endsWith('/') ? reposRoot : `${reposRoot}/`;
  return found.filter((f) => f.gitDir === null || !f.gitDir.startsWith(root)).map((f) => f.path);
}

/** What the operator is told, once, of a repo a worker made for itself. */
export const strayText = (path: string): string =>
  `A piece of work made a copy of a repo for itself at ${path}, instead of working in a worktree I provide. I deliver only from the worktrees I set up: each is on this thread's branch in my own clone of the repo, and that is what I push, open a pull request from, check and review. So anything committed in that copy is not delivered: it stays on this machine, on no branch I know. If that work is wanted, tell me which repo it belongs in and I will have it done again there.`;

/**
 * The repo worktrees in a thread's folder that nothing has on record. A repo
 * a thread changed with no record of it is never looked at by the gate: a
 * thread touched two repos, only the first was on record, and the second
 * repo's finished work sat with nobody holding it. Every tree found here is
 * put on record before the gate looks.
 */
export function unrecordedTrees(
  trees: readonly string[],
  recorded: readonly { tree: string }[],
): string[] {
  const known = new Set(recorded.map((r) => r.tree));
  return trees.filter((tree) => !known.has(tree));
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const prOf = (d: Pick<DeliveryFacts, 'prNumber'>) =>
  d.prNumber ? `pull request #${d.prNumber}` : 'no pull request yet';

/** How many things a review found that are to be fixed (a nit is not one). */
export const toFix = (notes: DeliveryReviewNotes | null): number =>
  notes?.findings.filter((f) => f.severity !== 'nit').length ?? 0;

/** Where a delivery stands, in words: "pull request #12, checks running". */
export function deliveryWords(d: DeliveryFacts): string {
  const failed = (d.checkRuns ?? []).filter((r) => r.state === 'failed').map((r) => r.name);
  const says = (): string => {
    switch (d.stage) {
      case 'built':
        return d.prNumber
          ? `${prOf(d)}, new work being pushed`
          : 'finished work, being pushed and its pull request opened';
      case 'pushed':
        return d.prNumber
          ? `${prOf(d)}, waiting for its checks`
          : 'pushed, pull request being opened';
      case 'checks_running':
        return `${prOf(d)}, checks running`;
      case 'checks_failed':
        return `${prOf(d)}, checks failed${failed.length > 0 ? ` (${failed.join(', ')})` : ''}, fixing`;
      case 'reviewing':
        return `${prOf(d)}, ${d.checks === 'none' ? 'no checks on this repo' : 'checks passed'}, being reviewed`;
      case 'review_failed': {
        const n = toFix(d.reviewNotes);
        return `${prOf(d)}, review found ${n > 0 ? count(n, 'thing', 'things') : 'problems'}, fixing`;
      }
      case 'stuck':
        return d.reason === HELD
          ? `${prOf(d)}, left as it is by you, not delivered`
          : `${prOf(d)}, not delivered: ${d.reason ?? 'it cannot move by itself'}. Waiting on you`;
      case 'delivered':
        return `delivered: ${deliveredLine(d)}`;
    }
  };
  return says();
}

/** The same with its repo, as a line: "emagineer-core: pull request #12, checks running". */
export const deliveryLine = (d: DeliveryFacts): string => `${d.repo}: ${deliveryWords(d)}`;

// ---- Send-backs: a fresh piece of work -----------------------------------------

const findings = (notes: DeliveryReviewNotes | null): string[] =>
  notes
    ? [
        notes.summary,
        ...notes.findings.map(
          (f, i) => `${i + 1}. ${f.severity}${f.where ? ` (${f.where})` : ''}: ${f.issue}`,
        ),
      ].filter(Boolean)
    : [];

/**
 * The order for the fresh piece of work a send-back becomes: its title, and
 * an ask that carries the whole failure, so a worker that has seen nothing
 * else can fix it.
 */
export function fixOrder(
  d: Pick<DeliveryFacts, 'repo' | 'branch' | 'base' | 'tree' | 'prNumber'>,
  back: SendBack,
): { title: string; ask: string } {
  const where = `The work is in ${d.tree}, on the branch ${d.branch}${d.prNumber ? ` (pull request #${d.prNumber} into ${d.base})` : ''}.`;
  const end =
    'Commit the fix on that branch. Do not push, merge or open a pull request: Mycroft pushes it and has it checked again. In your report say what you changed for each point.';
  switch (back.why) {
    case 'uncommitted':
      return {
        title: `Fix: work left uncommitted in ${d.repo}`,
        ask: [
          `Finished work in ${d.repo} was left in the worktree without being committed, so it cannot be delivered.`,
          where,
          'Not committed:',
          ...back.files.map((f) => `- ${f}`),
          'Commit what belongs to the work, and leave out or remove anything that does not (build output, temporary files). Do not push, merge or open a pull request: Mycroft delivers it.',
        ].join('\n'),
      };
    case 'checks':
      return {
        title: `Fix: checks failing on ${d.repo}`,
        ask: [
          `CI failed on the finished work in ${d.repo}.`,
          where,
          'Failed checks:',
          ...back.failed.map((r) => `- ${r.name}${r.url ? `: ${r.url}` : ''}`),
          ...(back.log
            ? ['', 'The end of the failed log:', '', '```', back.log, '```']
            : [
                '',
                'The log could not be read for you: read it with `gh run view --log-failed`, or from the links.',
              ]),
          '',
          `Find what fails, fix it, and run the same checks here before you finish. ${end}`,
        ].join('\n'),
      };
    case 'review': {
      const n = toFix(back.notes);
      return {
        title: `Fix: review found ${n > 0 ? count(n, 'thing', 'things') : 'problems'} in ${d.repo}`,
        ask: [
          `An independent review of the finished work in ${d.repo} found things to fix before it is delivered.`,
          where,
          'The review:',
          ...findings(back.notes),
          '',
          `Fix every blocker and concern. If a finding is wrong, change nothing for it and say why in your report. ${end}`,
        ].join('\n'),
      };
    }
    case 'operator':
      return {
        title: `Fix: your notes on ${d.repo}`,
        ask: [
          `The operator sent the finished work in ${d.repo} back before it is delivered.`,
          where,
          ...(back.note ? ['Their notes:', back.note] : ['They gave no notes of their own.']),
          ...(back.notes ? ['', 'The review as it stood:', ...findings(back.notes)] : []),
          '',
          `Make the changes. ${end}`,
        ].join('\n'),
      };
    case 'merge':
      return {
        title: `Fix: bring ${d.repo} up to date with ${d.base}`,
        ask: [
          `The pull request for the finished work in ${d.repo} could not be merged into ${d.base}.`,
          where,
          ...(back.detail ? ['What GitHub said:', back.detail] : []),
          '',
          `Bring the branch up to date with ${d.base} (fetch, then merge origin/${d.base} into it), resolve any conflicts keeping both sides' intent, and run the checks. ${end}`,
        ].join('\n'),
      };
  }
}

// ---- What Mycroft says as a delivery moves --------------------------------------

const link = (d: Pick<DeliveryFacts, 'prNumber' | 'prUrl'>) =>
  d.prNumber && d.prUrl ? `[pull request #${d.prNumber}](${d.prUrl})` : 'its pull request';

/** Said once, when a repo's finished work is pushed and its pull request is open. */
export const openedText = (d: DeliveryFacts): string =>
  `I have pushed the finished work in ${d.repo} and opened ${link(d)}. Its checks run now; when they pass it gets an independent review, and I will tell you when it is ready for you.`;

/** Said when finished work went back to be fixed, naming the piece of work that fixes it. */
export function sentBackText(d: DeliveryFacts, back: SendBack, title: string): string {
  const started = `I have started a piece of work to put it right: "${title}".`;
  switch (back.why) {
    case 'uncommitted':
      return `Some of the work in ${d.repo} was left uncommitted, so I could not deliver it. ${started}`;
    case 'checks':
      return `The checks failed on ${d.repo} (${link(d)}): ${back.failed.map((r) => r.name).join(', ')}. ${started}`;
    case 'review': {
      const n = toFix(back.notes);
      return `The review of ${d.repo} (${link(d)}) found ${n > 0 ? count(n, 'thing', 'things') : 'problems'} to fix${back.notes?.summary ? `: ${back.notes.summary}` : '.'} ${started}`;
    }
    case 'operator':
      return `I have sent the work in ${d.repo} back${back.note ? ' with your notes' : ''}. ${started}`;
    case 'merge':
      return `${link(d)} for ${d.repo} could not be merged into ${d.base}. ${started}`;
  }
}

/** Said when one repo is delivered and the thread is not ready to hand over yet. */
export const deliveredText = (d: DeliveryFacts): string =>
  `${d.repo} is delivered: ${link(d)}, ${d.checks === 'none' ? 'no checks on this repo' : 'checks passed'}, ${d.review === 'passed' ? 'review passed' : `review ${d.review ?? 'not made'}`}.`;

// ---- The question when a delivery cannot move by itself -------------------------

/** The three ways the operator can settle a delivery that is stuck, as outcomes, in this order. */
export const STUCK_CHOICES = [
  {
    choice: 'deliver',
    how: 'deliver',
    label: 'Deliver it as it is',
    detail: 'It counts as delivered with the checks and review as they stand.',
  },
  {
    choice: 'send_back',
    how: 'send_back',
    label: 'Keep trying, with my notes',
    detail: 'Type what should change; a fresh piece of work takes your notes and the review.',
  },
  {
    choice: 'leave',
    how: 'look',
    label: 'Leave it',
    detail: 'Nothing more is done with it until you say.',
  },
] as const;

/** The question as code puts it, when the core's model gave none. */
export const stuckQuestion = (d: DeliveryFacts, why: string): string =>
  `The work in ${d.repo} is built but I could not deliver it: ${why}.${d.prUrl ? ` It is in ${link(d)}.` : ''} What do you want done with it?`;

/**
 * What the core's model is told, to put the question in its own words (how
 * it is to answer is in its standing instructions, model.ts: "Delivery").
 */
export function stuckHappened(d: DeliveryFacts, why: string): string {
  return [
    `Finished work could not be delivered. The work in the repo ${d.repo} is built, and Mycroft could not deliver it by itself: ${why}.`,
    `Where it stands: ${deliveryLine(d)}.`,
    ...(d.prUrl ? [`Its pull request: ${d.prUrl}`] : []),
    ...(d.reviewNotes ? ['The review as it stands:', ...findings(d.reviewNotes)] : []),
  ].join('\n');
}

// ---- Ready for you ------------------------------------------------------------

export interface HandoverFacts {
  closed: boolean;
  items: { id: number; state: string }[];
  deliveries: {
    id: number;
    stage: string;
    reason: string | null;
    headSha: string | null;
    reviewSha: string | null;
  }[];
  /** Repos of the thread with finished work the gate has not delivered yet. */
  undelivered: number;
  /** Questions waiting on the operator in the thread, an earlier handover's own aside. */
  questions: number;
  /** What the thread's last handover stood on; null when it has had none. */
  last: string | null;
}

/** What a handover stands on: the pieces that are done and the deliveries as they are settled. */
export function handoverSignature(f: Pick<HandoverFacts, 'items' | 'deliveries'>): string {
  const done = f.items.filter((i) => i.state === 'done').map((i) => i.id);
  const settled = f.deliveries.map(
    (d) => `${d.id}:${d.stage}@${(d.reviewSha ?? d.headSha ?? '').slice(0, 12)}`,
  );
  return `w${done.join(',')}|d${settled.join(',')}`;
}

/**
 * Whether the thread is ready to hand to the operator: every piece of its
 * work is done (or was set aside), every repo it changed has a delivery and
 * each is settled, nothing waits on the operator, and this is not what the
 * last handover already stood on. New work finished and delivered later
 * changes what it stands on, so the handover is made again.
 *
 * A thread whose work touched no repo has nothing to deliver or merge, and
 * is not handed over this way: each piece's result is told as it comes.
 */
export function handoverDue(f: HandoverFacts): boolean {
  if (f.closed || f.questions > 0 || f.undelivered > 0) return false;
  if (!f.items.some((i) => i.state === 'done')) return false;
  if (f.items.some((i) => i.state !== 'done' && i.state !== 'set_aside')) return false;
  if (f.deliveries.length === 0 || !f.deliveries.every(isSettled)) return false;
  // Nothing was delivered at all: every repo was left as it is by the operator.
  if (!f.deliveries.some((d) => d.stage === 'delivered')) return false;
  return handoverSignature(f) !== f.last;
}

/** What a handover is written from. */
export interface HandoverContent {
  title: string;
  pieces: { title: string; result: string | null }[];
  /** Where the work knowingly differs from what was asked, and why. */
  adjustments: { what: string; why: string }[];
  deliveries: DeliveryFacts[];
  pages: string[];
  pictures: string[];
  files: string[];
  /** How many more files there are than are listed. */
  more: number;
}

// DISPLAY LIMIT, not a measured figure: how many pages, pictures and files a
// handover lists before it says how many more there are. The whole list is in
// the thread's Output tab.
export const HANDOVER_LISTED = 6;

const reviewWords = (d: DeliveryFacts): string => {
  if (d.stage !== 'delivered') return 'left as it is by you, not delivered';
  const checks =
    d.checks === 'none'
      ? 'no checks on this repo'
      : `checks passed (${(d.checkRuns ?? []).length})`;
  if (d.review === null) return 'merged';
  if (d.review !== 'passed') return `${checks}, delivered as it is by you (review ${d.review})`;
  const n = toFix(d.reviewNotes);
  return `${checks}, review passed${n > 0 ? ` with ${count(n, 'concern', 'concerns')}` : ''}`;
};

/** What to look at, as links and paths, one to a line. */
export function lookAtLines(c: HandoverContent): string[] {
  const out = c.deliveries.map((d) =>
    d.prNumber && d.prUrl
      ? `- [${d.repo}: pull request #${d.prNumber}](${d.prUrl}): ${reviewWords(d)}`
      : `- ${d.repo} (${d.branch}): ${reviewWords(d)}`,
  );
  for (const url of c.pages.slice(0, HANDOVER_LISTED)) out.push(`- Page: ${url}`);
  for (const path of c.pictures.slice(0, HANDOVER_LISTED)) out.push(`- Picture: ${path}`);
  for (const path of c.files.slice(0, HANDOVER_LISTED)) out.push(`- File: ${path}`);
  const more =
    c.more +
    Math.max(0, c.pages.length - HANDOVER_LISTED) +
    Math.max(0, c.pictures.length - HANDOVER_LISTED) +
    Math.max(0, c.files.length - HANDOVER_LISTED);
  if (more > 0) out.push(`- ${more} more in the Output tab.`);
  return out;
}

const adjusted = (c: HandoverContent): string[] =>
  c.adjustments.map((a) => `Adjusted from your request: ${a.what}${a.why ? ` Why: ${a.why}` : ''}`);

/** The heading the steps to check the work come under; the model is told to use it. */
export const CHECK_HEADING = '**To check it**';

/**
 * What the core's model is told, to write the handover's summary and how to
 * check it (how it is to answer is in its standing instructions, model.ts:
 * "Delivery").
 */
export function handoverHappened(c: HandoverContent): string {
  return [
    'The thread is ready for the operator. Every piece of its work is done and every repo it changed is delivered: pushed, pull request open, checks and an independent review settled. It is now handed to them to look at.',
    '',
    'The pieces of work and what each reported:',
    ...c.pieces.map((p) => `- ${p.title}: ${p.result ?? '(no result on record)'}`),
    '',
    'Delivered:',
    ...c.deliveries.map((d) => `- ${deliveryLine(d)}`),
    ...(c.adjustments.length > 0
      ? [
          '',
          'Where the work knowingly differs from what was asked (these lines are added after your summary for you; do not repeat them):',
          ...adjusted(c).map((a) => `- ${a}`),
        ]
      : []),
    ...(c.files.length + c.pictures.length + c.pages.length > 0
      ? ['', 'What was made:', ...[...c.pages, ...c.pictures, ...c.files].map((f) => `- ${f}`)]
      : []),
  ].join('\n');
}

/**
 * The handover as the operator reads it: the summary, any adjustments, what
 * to look at, then how to check it. `written` is the model's summary and
 * steps; with none, the summary is the pieces' own results and the steps are
 * the plain ones.
 */
export function handoverText(c: HandoverContent, written: string | null): string {
  const at = written?.indexOf(CHECK_HEADING) ?? -1;
  const summary =
    (written === null ? '' : at >= 0 ? written.slice(0, at) : written).trim() ||
    c.pieces.map((p) => `- ${p.title}${p.result ? `: ${p.result}` : ''}`).join('\n');
  const steps =
    (written !== null && at >= 0 ? written.slice(at + CHECK_HEADING.length).trim() : '') ||
    [
      `1. Open ${c.deliveries.length === 1 ? 'the pull request' : 'each pull request'} above and read what changed.`,
      '2. Check its checks and the review are as said here.',
    ].join('\n');
  return [
    `**Ready for you: ${c.title}**`,
    '',
    summary,
    ...(c.adjustments.length > 0 ? ['', ...adjusted(c)] : []),
    '',
    '**Look at**',
    ...lookAtLines(c),
    '',
    CHECK_HEADING,
    steps,
  ].join('\n');
}

/** The three choices a handover's question carries, in this order. */
export const HANDOVER_CHOICES = [
  {
    core: 'merge',
    how: 'merge',
    label: 'Good: merge it',
    detail:
      'Mycroft merges the pull requests. Nothing is deployed: deploying is not part of this yet.',
  },
  {
    core: 'change',
    how: 'look',
    label: 'Change something',
    detail: 'Nothing is merged. Your next line here becomes work.',
  },
  {
    core: 'not_now',
    how: 'look',
    label: 'Not now',
    detail: 'Nothing happens. This stays here for when you are ready.',
  },
] as const;
export type HandoverChoice = (typeof HANDOVER_CHOICES)[number]['core'];

export const handoverQuestion = (title: string): string =>
  `"${title}" is ready for you. What next?`;

/** What carrying out a handover's choice needs from outside. */
export interface HandoverDeps {
  /** Merge the thread's delivered pull requests, deploying nothing. Returns what was done, in words. */
  merge(threadId: number): Promise<string>;
  /** Start a piece of work from the operator's own words. Returns its title. */
  startWork(threadId: number, ask: string): Promise<string>;
}

export const NOT_DEPLOYED =
  'Nothing was deployed: deploying is not part of this yet, so that is still yours to do or to ask for.';

/**
 * Carry out the operator's choice on a handover. Merging goes through the
 * release path every delivery uses, and only merges. A change with words
 * becomes a piece of work at once; without, the next line typed does. Not
 * now does nothing at all.
 */
export async function carryHandover(
  choice: HandoverChoice,
  threadId: number,
  typed: string | undefined,
  deps: HandoverDeps,
): Promise<string> {
  if (choice === 'merge') return `${await deps.merge(threadId)} ${NOT_DEPLOYED}`;
  if (choice === 'change') {
    if (!typed?.trim())
      return 'Nothing was merged. Tell me what to change: your next line here becomes work.';
    const title = await deps.startWork(threadId, typed.trim());
    return `Nothing was merged. I have started a piece of work for the change: "${title}". When it is done and delivered I will hand this back to you.`;
  }
  return 'Nothing was merged and nothing changes. It stays here for when you are ready.';
}
