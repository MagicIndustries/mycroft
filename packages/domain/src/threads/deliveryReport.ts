import { createHash } from 'node:crypto';
import type { Delivery } from '@app/shared/delivery/delivery.schemas.js';
import { deliveredLine } from './doneGate.js';

// The delivery report: what a batch of work came to, said to the operator once
// every piece has gone as far as it can without them. Pure: the pieces are
// handed in, so when a report is due and what it says can be tested.
//
// The operator, 2026-12-27: hand out a batch, come back to one place that says
// what is ready to review (with the PR and anything to look at), what needs
// them, and nothing else; no working through child threads one by one.

export type ItemClass =
  /** Every branch through the gate: a PR, CI and the review passed. */
  | 'delivered'
  /** Held on the operator: a question, or the gate gave up and asked. */
  | 'needs_you'
  /** Still going: a session at work, CI running, a fix under way, not started. */
  | 'working'
  /** Closed with nothing to review: research, a plan, a change carried by another piece. */
  | 'done'
  /** Its session stopped with the thread open and nothing delivered. */
  | 'stopped';

export type ReportDelivery = Pick<
  Delivery,
  | 'repo'
  | 'branch'
  | 'tree'
  | 'pushedAt'
  | 'stage'
  | 'headSha'
  | 'prNumber'
  | 'prUrl'
  | 'base'
  | 'checks'
  | 'checkRuns'
  | 'review'
  | 'reviewNotes'
  | 'reason'
>;

export interface ReportItem {
  thread_id: number;
  title: string;
  /** The thread's state as the console shows it (state.ts). */
  state: string;
  closed: boolean;
  deliveries: ReportDelivery[];
  /** What it says it needs from the operator, when it is held on them. */
  needs: string | null;
  /** Its standing result, in a line, when it made one. */
  result: string | null;
  /** Things to look at that its result named (a preview, a build, a file). */
  outputs: { label: string; at: string }[];
}

const MOVING = ['built', 'pushed', 'checks_running', 'checks_failed', 'reviewing', 'review_failed'];
const RUNNING = ['running', 'waiting', 'unstarted'];

export function classify(item: ReportItem): ItemClass {
  if (item.state === 'needs_you' || item.deliveries.some((d) => d.stage === 'stuck'))
    return 'needs_you';
  if (RUNNING.includes(item.state) || item.deliveries.some((d) => MOVING.includes(d.stage)))
    return 'working';
  if (item.deliveries.length > 0 && item.deliveries.every((d) => d.stage === 'delivered'))
    return 'delivered';
  return item.closed ? 'done' : 'stopped';
}

/** Whether the batch has gone as far as it can without the operator. */
export function reportDue(items: ReportItem[]): boolean {
  return items.length > 0 && items.every((i) => classify(i) !== 'working');
}

/**
 * What the report stands on: each piece, how it stands, and the commit each
 * branch is at. A report is made again only when this changes, so a watch
 * that looks twice does not tell the operator twice.
 */
export function reportSignature(items: ReportItem[]): string {
  const facts = items
    .map(
      (i) =>
        `${i.thread_id}:${classify(i)}:${i.deliveries.map((d) => `${d.repo}@${d.headSha ?? '-'}/${d.stage}`).join(',')}`,
    )
    .sort()
    .join('|');
  return createHash('sha1').update(facts).digest('hex').slice(0, 16);
}

/** The one line the operator is alerted with. */
export function reportHeadline(title: string, items: ReportItem[]): string {
  const count = (c: ItemClass) => items.filter((i) => classify(i) === c).length;
  const parts = [
    count('delivered') > 0 ? `${count('delivered')} ready to review` : null,
    count('needs_you') > 0
      ? `${count('needs_you')} need${count('needs_you') === 1 ? 's' : ''} you`
      : null,
    count('stopped') > 0 ? `${count('stopped')} stopped without delivering` : null,
    count('done') > 0 ? `${count('done')} done with nothing to review` : null,
  ].filter(Boolean);
  return `"${title}": ${parts.join(', ')}.`;
}

const ORDER: ItemClass[] = ['needs_you', 'delivered', 'stopped', 'done'];

/**
 * The pieces in the order the report shows them, each with the number the
 * operator answers by: what needs them first, then what is ready to review.
 * The operator, 2026-12-27: anything shown for a response is numbered.
 */
export function numbered(items: ReportItem[]): { n: number; item: ReportItem; cls: ItemClass }[] {
  const out: { n: number; item: ReportItem; cls: ItemClass }[] = [];
  for (const cls of ORDER)
    for (const item of items)
      if (classify(item) === cls) out.push({ n: out.length + 1, item, cls });
  return out;
}

/** A piece's review points, numbered under it (2.1, 2.2): concerns and blockers, then adjustments. */
function pointsOf(n: number, d: ReportDelivery): string[] {
  const notes = d.reviewNotes;
  if (!notes) return [];
  const points = [
    ...notes.findings
      .filter((f) => f.severity !== 'nit')
      .map((f) => `${f.severity}${f.where ? ` (${f.where})` : ''}: ${f.issue}`),
    ...(notes.adjustments ?? []).map(
      (x) => `adjusted from your request: ${x.what}${x.why ? ` Why: ${x.why}` : ''}`,
    ),
  ];
  return [
    ...points.map((p, i) => `    - ${n}.${i + 1} ${p}`),
    ...(notes.unchecked?.length ? [`    - Not checked yet: ${notes.unchecked.join('; ')}`] : []),
  ];
}

const link = (i: ReportItem) => `**${i.title}** (thread ${i.thread_id})`;

/** Why a piece needs the operator, in a line. */
export function needsLine(i: ReportItem): string {
  const stuck = i.deliveries.find((d) => d.stage === 'stuck');
  return (
    i.needs ??
    (stuck?.reason === 'held by the operator'
      ? 'built, not delivered: you said to hold it'
      : stuck
        ? `built, not delivered: ${stuck.reason ?? 'the gate stopped'}`
        : 'it is waiting on you')
  );
}

/** One piece that needs the operator, numbered, with its PR, the review and its points. */
export function needsBlock(n: number, i: ReportItem): string[] {
  const lines = [`${n}. ${link(i)}: ${needsLine(i)}`];
  for (const d of i.deliveries.filter((x) => x.stage === 'stuck')) {
    if (d.prUrl) lines.push(`    - ${d.repo}: pull request #${d.prNumber} (${d.prUrl})`);
    if (d.reviewNotes?.summary) lines.push(`    - Review: ${d.reviewNotes.summary}`);
    lines.push(...pointsOf(n, d));
  }
  return lines;
}

/** The report itself, in markdown: what needs the operator, then what to review, numbered throughout. */
export function reportText(title: string, items: ReportItem[]): string {
  const rows = numbered(items);
  const lines: string[] = [`## Delivery report: ${title}`, '', reportHeadline(title, items)];
  const section = (
    cls: ItemClass,
    heading: string,
    body: (n: number, i: ReportItem) => string[],
  ) => {
    const these = rows.filter((r) => r.cls === cls);
    if (these.length === 0) return;
    lines.push('', `### ${heading}`);
    for (const r of these) lines.push(...body(r.n, r.item));
  };
  section('needs_you', 'Needs you', needsBlock);
  section('delivered', 'Ready for you to review', (n, i) => [
    `${n}. ${link(i)}${i.result ? `: ${i.result}` : ''}`,
    ...i.deliveries.flatMap((d) => [`    - ${d.repo}: ${deliveredLine(d)}`, ...pointsOf(n, d)]),
    ...i.outputs.map((o) => `    - To look at: ${o.label}: ${o.at}`),
  ]);
  section('stopped', 'Stopped without delivering', (n, i) => [
    `${n}. ${link(i)}: ${i.result ?? 'its session stopped without a result or a branch to deliver.'}`,
  ]);
  section('done', 'Done, nothing to review', (n, i) => [
    `${n}. ${link(i)}${i.result ? `: ${i.result}` : ''}`,
  ]);
  // Only pieces the operator has not already said to hold are asked about.
  const needs = rows.some(
    (r) =>
      r.cls === 'needs_you' && !r.item.deliveries.some((d) => d.reason === 'held by the operator'),
  );
  const ready = rows.filter((r) => r.cls === 'delivered').length;
  if (needs) lines.push('', 'Answer what needs you in the question below, by number.');
  if (ready > 0)
    lines.push(
      '',
      `Next: review ${ready === 1 ? 'it' : 'them'}, then say here which to merge, which to hold, and what to send back, by number.`,
    );
  return lines.join('\n');
}

/**
 * Split an answer to a numbered question into notes for each item. A line
 * that starts with an item's number ("2: ...", "2. ...", "2) ...", or a
 * point under it, "2.1 ...") is for that item; anything else is for all.
 */
export function splitAnswer(
  text: string,
  numbers: number[],
): { all: string; each: Map<number, string> } {
  const each = new Map<number, string>();
  const all: string[] = [];
  for (const line of text.split('\n')) {
    // "2: x", "2. x", "2) x", "2 - x"; a point under it, "2.1 x" or "2.1: x".
    const m = /^\s*(\d+)(?:\.\d+[.:)]?\s+|\s*[:.)\-–]\s*)(.*)$/.exec(line);
    const n = m ? Number(m[1]) : Number.NaN;
    if (m && numbers.includes(n)) {
      const note = (m[2] ?? '').trim();
      each.set(n, [each.get(n), note].filter(Boolean).join('\n'));
    } else if (line.trim()) all.push(line.trim());
  }
  return { all: all.join('\n'), each };
}

/** What the operator's note for one piece asks: deliver it as it is, hold it, or send it back. */
export function noteMeans(note: string): 'deliver' | 'hold' | 'send_back' {
  if (/^\s*(deliver|ship|accept)\b/i.test(note)) return 'deliver';
  if (/^\s*(hold|leave|skip|wait)\b/i.test(note)) return 'hold';
  return 'send_back';
}
