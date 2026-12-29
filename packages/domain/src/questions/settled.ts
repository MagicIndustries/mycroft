import type { Actor } from '@hodor/core';
import { askClaude } from '../ownCall/ask.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { bridgeService } from '../bridge/bridge.service.js';
import { operatorQuestionService } from '../operatorQuestion/operatorQuestion.service.js';
import { noteOwn } from '../orchestrator/own.js';
import { threadService } from '../thread/thread.service.js';

// What the operator has already decided, across a whole chain of threads.
//
// The operator, 2026-12-28: "across threads i was repeatedly asked about the
// android app id though i had answered it several times". He answered in the
// parent (205), in a card from one child (218), and in words in that child;
// the sessions of the parent and other children did not hear, and asked again.
// So an answer is told to every live session in the chain, and a question that
// an earlier answer already settles is not put to him again: the session is
// told the answer instead, and the thread says that Mycroft did so.

// PLACEHOLDER, not measured: how long an answer counts as settling the same
// question asked elsewhere in the chain. A batch's work runs over a day.
const DECIDED_WITHIN_MS = 24 * 60 * 60_000;
// PLACEHOLDER, not measured: how long the check may take before the question
// is simply put to the operator.
const SETTLED_TIMEOUT_MS = 20_000;
const settledModel = () => process.env['MYCROFT_SETTLED_MODEL'] || 'haiku';

interface ThreadLike {
  id: number;
  parent_id: number | null;
  title: string;
}

/** The thread at the top of a thread's chain, and every thread under it. */
export async function chainThreads(threadId: number): Promise<ThreadLike[]> {
  let top = await threadService.findById(threadId);
  for (let hops = 0; top && top.parent_id !== null && hops < 20; hops++) {
    const up = await threadService.findById(top.parent_id);
    if (!up) break;
    top = up;
  }
  if (!top) return [];
  const out: ThreadLike[] = [top];
  let level: ThreadLike[] = [top];
  for (let depth = 0; depth < 6 && level.length > 0; depth++) {
    const next: ThreadLike[] = [];
    for (const t of level) next.push(...(await threadService.findChildren(t.id)));
    out.push(...next);
    level = next;
  }
  return out;
}

export interface Decision {
  question: string;
  answer: string;
  where: string;
  at: Date;
}

/** What the operator answered in the chain lately, newest first. */
export async function decisionsAround(threadId: number, now = Date.now()): Promise<Decision[]> {
  const chain = await chainThreads(threadId);
  const title = new Map(chain.map((t) => [t.id, t.title]));
  const rows = await operatorQuestionService.findForThreads(chain.map((t) => t.id));
  return rows
    .filter(
      (q) =>
        q.status === 'answered' &&
        q.answer &&
        q.answeredAt &&
        now - q.answeredAt.getTime() <= DECIDED_WITHIN_MS,
    )
    .sort((a, b) => (b.answeredAt?.getTime() ?? 0) - (a.answeredAt?.getTime() ?? 0))
    .map((q) => ({
      question: q.question,
      answer: q.answer ?? '',
      where: title.get(q.thread_id ?? 0) ?? 'a thread',
      at: q.answeredAt as Date,
    }));
}

const SYSTEM = [
  'You check whether the operator has already answered a question a coding session wants to ask him.',
  'You get his recent answers (each with the question it answered) and the new question.',
  'settled is true only when one of his answers plainly decides what the new question asks, so asking again would make him repeat himself. A related answer that leaves the new choice open is not settled. When unsure, settled is false.',
  'When settled, which is the number of that answer, and tell is one or two plain sentences to the session: what he decided and that it should go on with it.',
].join('\n');

const SCHEMA = {
  type: 'object',
  properties: {
    settled: { type: 'boolean' },
    which: { type: 'integer' },
    tell: { type: 'string' },
  },
  required: ['settled'],
};

const clip = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

/** The earlier answer that already settles this question, if one does. Null on any doubt or failure. */
export async function settledBy(
  threadId: number,
  question: string,
): Promise<{ decision: Decision; tell: string } | null> {
  const decisions = (await decisionsAround(threadId)).slice(0, 12);
  if (decisions.length === 0) return null;
  const prompt = [
    '<answers>',
    ...decisions.map(
      (d, i) =>
        `${i + 1}. Question: ${clip(d.question, 600)}\n   He answered: ${clip(d.answer, 400)}`,
    ),
    '</answers>',
    `<new_question>\n${clip(question, 2000)}\n</new_question>`,
  ].join('\n');
  const asked = await askClaude({
    job: 'settled',
    model: settledModel(),
    system: SYSTEM,
    prompt,
    schema: SCHEMA,
    timeoutMs: SETTLED_TIMEOUT_MS,
  }).catch(() => null);
  if (!asked?.ok) return null;
  const a = asked.answer as { settled?: unknown; which?: unknown; tell?: unknown } | null;
  if (a?.settled !== true || typeof a.which !== 'number') return null;
  const decision = decisions[a.which - 1];
  if (!decision) return null;
  return {
    decision,
    tell: typeof a.tell === 'string' && a.tell.trim() ? a.tell.trim() : decision.answer,
  };
}

const firstLine = (text: string) =>
  clip((text.split('\n').find((l) => l.trim()) ?? '').trim(), 160);

/**
 * A session was about to ask what an earlier answer settles: tell it that
 * answer, and say in its thread that Mycroft did, so nothing is hidden.
 */
export async function tellSettled(
  session: { id: number; thread_id: number | null },
  question: string,
  found: { decision: Decision; tell: string },
  actor: Actor,
  // False when the session hears it as the answer to its own call instead.
  send = true,
): Promise<void> {
  const { decision } = found;
  if (send)
    await bridgeService
      .sendFromMycroft(
        session.id,
        `Mycroft: the operator already answered this (in "${decision.where}"): "${firstLine(decision.question)}" → ${decision.answer}. ${found.tell} Ask him again only if your question is truly different, and say how.`,
        actor,
        { delivery: 'wake', kind: 'answer' },
      )
      .catch(() => undefined);
  await noteOwn({
    kind: 'settled_question',
    thread_id: session.thread_id,
    session_id: session.id,
    summary: `Its session asked "${firstLine(question)}". You already answered that in "${decision.where}" ("${clip(decision.answer, 160)}"), so I gave it your answer instead of asking you again.`,
  });
  if (session.thread_id !== null) await threadService.announce(session.thread_id);
}

/**
 * The operator answered a question: every other live session in the chain
 * hears it with its next step, so none of them asks it again.
 */
export async function shareAnswer(
  row: { id: number; thread_id: number | null; session_id: number | null; question: string },
  answer: string,
  actor: Actor,
): Promise<void> {
  if (row.thread_id === null) return;
  const chain = await chainThreads(row.thread_id);
  const where = chain.find((t) => t.id === row.thread_id)?.title ?? 'a thread';
  const sessions = await agentSessionService.findForThreads(chain.map((t) => t.id));
  for (const s of sessions) {
    // Only sessions still running hear it: an ended one would only pile it up unread.
    if (s.id === row.session_id || s.state === 'ended') continue;
    await bridgeService
      .sendFromMycroft(
        s.id,
        `Mycroft, for your information: the operator decided in "${where}": "${firstLine(row.question)}" → ${answer}. If your work touches this, follow it; do not ask him again.`,
        actor,
        { delivery: 'keep', kind: 'answer' },
      )
      .catch(() => undefined);
  }
}
