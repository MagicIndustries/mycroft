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

function findingsOf(d: ReportDelivery): string[] {
  return (d.reviewNotes?.findings ?? [])
    .filter((f) => f.severity !== 'nit')
    .map((f) => `    - ${f.severity}${f.where ? ` (${f.where})` : ''}: ${f.issue}`);
}

/** The report itself, in markdown: what to review first, then what needs the operator. */
export function reportText(title: string, items: ReportItem[]): string {
  const of = (c: ItemClass) => items.filter((i) => classify(i) === c);
  const link = (i: ReportItem) => `**${i.title}** (thread ${i.thread_id})`;
  const lines: string[] = [`## Delivery report: ${title}`, '', reportHeadline(title, items)];

  const delivered = of('delivered');
  if (delivered.length > 0) {
    lines.push('', '### Ready for you to review');
    for (const i of delivered) {
      lines.push(`- ${link(i)}${i.result ? `: ${i.result}` : ''}`);
      for (const d of i.deliveries) {
        lines.push(`  - ${d.repo}: ${deliveredLine(d)}`);
        lines.push(...findingsOf(d));
      }
      for (const o of i.outputs) lines.push(`  - To look at: ${o.label}: ${o.at}`);
    }
  }
  const needs = of('needs_you');
  if (needs.length > 0) {
    lines.push('', '### Needs you');
    for (const i of needs) {
      const stuck = i.deliveries.find((d) => d.stage === 'stuck');
      lines.push(
        `- ${link(i)}: ${i.needs ?? (stuck ? `built, not delivered: ${stuck.reason ?? 'the gate stopped'}` : 'it is waiting on you')}`,
      );
      if (stuck?.prUrl)
        lines.push(`  - ${stuck.repo}: pull request #${stuck.prNumber} (${stuck.prUrl})`);
    }
  }
  const stopped = of('stopped');
  if (stopped.length > 0) {
    lines.push('', '### Stopped without delivering');
    for (const i of stopped)
      lines.push(
        `- ${link(i)}: ${i.result ?? 'its session stopped without a result or a branch to deliver.'}`,
      );
  }
  const done = of('done');
  if (done.length > 0) {
    lines.push('', '### Done, nothing to review');
    for (const i of done) lines.push(`- ${link(i)}${i.result ? `: ${i.result}` : ''}`);
  }
  if (delivered.length > 0)
    lines.push(
      '',
      `Next: review ${delivered.length === 1 ? 'it' : 'them'}, then say here which to merge, which to hold, and what to send back.`,
    );
  else if (needs.length > 0) lines.push('', 'Next: answer what needs you above.');
  return lines.join('\n');
}
