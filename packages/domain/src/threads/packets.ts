import type { ResultPacketKind } from '@app/shared/resultPacket/resultPacket.constants.js';
import type { PacketDetails } from '@app/shared/resultPacket/resultPacket.schemas.js';

// How a result packet reads as text, for a session or the history. The
// packet itself stays in the store: a waiting thread is told that it is
// there and what it says in brief, and reads the rest with read_packets
// when it needs it, rather than having every report pasted whole into its
// conversation. What it must not miss (findings, questions, what to do
// next) is always in what it is told, whatever its length.

export interface PacketLike {
  id: number;
  thread_id: number;
  kind: ResultPacketKind;
  summary: string;
  body: string | null;
  details: PacketDetails | null;
}

const KIND_WORDS: Record<ResultPacketKind, string> = {
  result: 'Result',
  progress: 'Progress',
  blocked: 'Blocked',
  needs_decision: 'Needs a decision',
  error: 'Error',
};

/** The packet as markdown. `full` adds the body and the change list; findings, questions and next are always in. */
export function packetText(p: PacketLike, full = false): string {
  const d = p.details ?? {};
  const lines = [`${KIND_WORDS[p.kind]} (packet ${p.id} of thread ${p.thread_id}): ${p.summary}`];
  if (d.pr) lines.push(`Pull request #${d.pr.number}: ${d.pr.url}`);
  else if (d.branch) lines.push(`Branch: ${d.branch}`);
  if (d.findings?.length) lines.push('Findings:', ...d.findings.map((f) => `- ${f}`));
  if (d.questions?.length) lines.push('Questions:', ...d.questions.map((q) => `- ${q}`));
  if (d.next) lines.push(`Next: ${d.next}`);
  if (full) {
    if (d.changes?.length) lines.push('Changes:', ...d.changes.map((c) => `- ${c}`));
    if (d.checks?.length) lines.push('Checks:', ...d.checks.map((c) => `- ${c.name}: ${c.state}`));
    if (d.outputs?.length) lines.push('Outputs:', ...d.outputs.map((o) => `- ${o.label}: ${o.at}`));
    if (p.body) lines.push('', p.body);
  } else if (p.body || d.changes?.length || d.outputs?.length || d.checks?.length) {
    lines.push(`More in the packet: read_packets with thread_id ${p.thread_id} shows it whole.`);
  }
  return lines.join('\n');
}

/** Which packet stands as a thread's result: its newest result, else its newest of any other closing kind. */
export function standingResult<T extends { kind: ResultPacketKind }>(packets: T[]): T | null {
  const closing = packets.filter((p) => p.kind !== 'progress');
  return closing.findLast((p) => p.kind === 'result') ?? closing.at(-1) ?? null;
}
