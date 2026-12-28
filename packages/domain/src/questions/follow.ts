import type { Actor } from '@hodor/core';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { operatorQuestionService } from '../operatorQuestion/operatorQuestion.service.js';
import { noteOwn } from '../orchestrator/own.js';
import { askClaude } from '../ownCall/ask.js';
import { threadService } from '../thread/thread.service.js';
import {
  answeredByLine,
  GONE_OUTCOME,
  LINE_OUTCOME,
  ownedOpen,
  readSettled,
  replyOutcome,
  SETTLE_SCHEMA,
  settleableByReply,
  settlePrompt,
  takenToAnswer,
  type QuestionLike,
  type SettleMode,
} from './ownership.js';
import { shareAnswer } from './settled.js';

// Questions follow the session that answers for them (ownership.ts has the
// rules and why): checked against his typed lines and its closing words, and
// withdrawn when it ends with nobody taking over.

// PLACEHOLDER, not measured: how long the check of a typed line may hold up
// the line's delivery before it goes on with every question left open.
// Replace with the check's measured time (askClaude records each call's).
const LINE_CHECK_TIMEOUT_MS = 15_000;
// PLACEHOLDER, not measured: the same for a turn's closing words; nothing
// waits on that one, so it may take as long as the chain check does.
const REPLY_CHECK_TIMEOUT_MS = 20_000;
const followModel = () =>
  process.env['MYCROFT_FOLLOW_MODEL'] || process.env['MYCROFT_SETTLED_MODEL'] || 'haiku';

/** A session and the sessions it took over from, newest first. */
async function chainOf(sessionId: number): Promise<number[]> {
  const out: number[] = [];
  let at = await agentSessionService.findById(sessionId);
  while (at && out.length < 50) {
    out.push(at.id);
    if (at.replaces_session_id === null) break;
    at = await agentSessionService.findById(at.replaces_session_id);
  }
  return out;
}

/** The questions a model call took as settled. Any failure or timeout settles none. */
async function settledIn<T extends QuestionLike>(
  questions: T[],
  text: string,
  mode: SettleMode,
): Promise<{ q: T; why: string }[]> {
  const { system, prompt } = settlePrompt(questions, text, mode);
  const asked = await askClaude({
    job: mode === 'line' ? 'answered_by_line' : 'settled_by_reply',
    model: followModel(),
    system,
    prompt,
    schema: SETTLE_SCHEMA,
    timeoutMs: mode === 'line' ? LINE_CHECK_TIMEOUT_MS : REPLY_CHECK_TIMEOUT_MS,
  }).catch(() => null);
  return asked?.ok ? readSettled(asked.answer, questions) : [];
}

async function announce(threadId: number | null): Promise<void> {
  if (threadId === null) return;
  await threadService.announce(threadId);
  const thread = await threadService.findById(threadId);
  if (thread?.parent_id) await threadService.announce(thread.parent_id);
}

/**
 * A line the operator typed is going to a session: the open questions its
 * chain owns that the line answers are marked answered with it. Returns what
 * to tell the session with the line, and what to tell him; both empty when
 * nothing was answered.
 */
export async function lineAnswers(
  session: { id: number; thread_id: number | null },
  line: string,
  actor: Actor,
): Promise<{ toSession: string; toOperator: string }> {
  const none = { toSession: '', toOperator: '' };
  if (session.thread_id === null || !line.trim()) return none;
  const chain = await chainOf(session.id);
  const open = ownedOpen(await operatorQuestionService.findOpenForThread(session.thread_id), chain);
  if (open.length === 0) return none;
  const settled = await settledIn(open, line, 'line');
  const answered: typeof open = [];
  for (const { q } of settled) {
    // Answered by a card meanwhile: that answer stands.
    const now = await operatorQuestionService.findById(q.id);
    if (now?.status !== 'open') continue;
    await operatorQuestionService.update(
      q.id,
      {
        status: 'answered',
        answer: line.trim(),
        answeredAt: new Date(),
        outcome: LINE_OUTCOME,
        session_id: session.id,
      },
      actor,
    );
    answered.push(q);
    void shareAnswer({ ...q, session_id: session.id }, line.trim(), actor).catch(() => undefined);
  }
  if (answered.length === 0) return none;
  await announce(session.thread_id);
  return { toSession: takenToAnswer(answered), toOperator: answeredByLine(answered) };
}

/** A session's turn ended: its own open questions that its closing words show as settled are closed. */
export async function replySettles(
  session: { id: number; thread_id: number | null; title: string },
  reply: string,
  raised: string | null,
  actor: Actor,
): Promise<void> {
  if (session.thread_id === null) return;
  const open = settleableByReply(
    await operatorQuestionService.findOpenForThread(session.thread_id),
    session.id,
    raised,
  );
  if (open.length === 0) return;
  const settled = await settledIn(open, reply, 'reply');
  let closed = 0;
  for (const { q, why } of settled) {
    const now = await operatorQuestionService.findById(q.id);
    if (now?.status !== 'open') continue;
    await operatorQuestionService.update(
      q.id,
      { status: 'withdrawn', outcome: replyOutcome(why) },
      actor,
    );
    closed++;
    void noteOwn({
      kind: 'settled_question',
      thread_id: session.thread_id,
      session_id: session.id,
      summary: `Closed question ${q.id} ("${q.question.split('\n')[0]?.slice(0, 140)}"): ${replyOutcome(why)}`,
    });
  }
  if (closed > 0) await announce(session.thread_id);
}

/** A session ended with nobody taking over: what it left waiting on the operator is withdrawn, saying so. */
export async function sessionGone(
  session: { id: number; thread_id: number | null; title: string },
  actor: Actor,
): Promise<void> {
  const open = ownedOpen(await operatorQuestionService.findOpenForSessions([session.id]), [
    session.id,
  ]);
  if (open.length === 0) return;
  for (const q of open)
    await operatorQuestionService.update(
      q.id,
      { status: 'withdrawn', outcome: GONE_OUTCOME },
      actor,
    );
  void noteOwn({
    kind: 'settled_question',
    thread_id: session.thread_id,
    session_id: session.id,
    summary: `The session ${session.title} ended and no session took over, so I withdrew ${open.length === 1 ? 'its question' : `its ${open.length} questions`} to you: ${open.map((q) => `${q.id} ("${q.question.split('\n')[0]?.slice(0, 100)}")`).join('; ')}. Say it in the thread to start the work again.`,
  });
  await announce(session.thread_id);
}
