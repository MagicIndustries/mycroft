import type { Actor } from '@hodor/core';
import { mergeConflictService } from '../mergeConflict/mergeConflict.service.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { parkedItemService } from '../parkedItem/parkedItem.service.js';
import { sessionEventService } from '../sessionEvent/sessionEvent.service.js';
import { promptKind } from '../bridge/promptKind.js';
import { operatorQuestionService } from '../operatorQuestion/operatorQuestion.service.js';
import { threadService } from '../thread/thread.service.js';
import {
  askedInReply,
  clipLine,
  firstLine,
  gitFacts,
  needsFrom,
  sameQuestion,
  type HandoverFacts,
} from './handover.js';

// PLACEHOLDER, not measured: how far back in a session's log to look for the
// last thing a person asked it. Enough to cover a turn with many tool calls.
const LOOK_BACK = 100;

const PROMPT_EVENTS = new Set(['hook.UserPromptSubmit', 'harness.prompt']);

// PLACEHOLDER, not measured: how long an answered question counts as answered
// when a session asks it again in the same words; long enough to cover the
// turns that follow an answer.
const ASKED_AGAIN_MS = 6 * 60 * 60_000;

/**
 * A question a session put in its closing words, made a card the operator can
 * see and answer, here or in the thread above (the operator, 2026-12-28: "need
 * you" kept showing with no question on screen, and came back for questions
 * already answered). Its options are empty: the answer is in words, and the
 * session is woken for it. Returns false when the operator already answered
 * the same question lately, so nothing is raised again.
 */
type SettleFirst = (
  session: { id: number; thread_id: number | null },
  text: string,
  actor: Actor,
) => Promise<boolean>;
let settleFirst: SettleFirst | null = null;
/** Who checks a question against what the operator already answered, before it is put to him (questions/settled.ts). */
export function onReplyQuestion(handler: SettleFirst): void {
  settleFirst = handler;
}

type TurnSettles = (
  session: { id: number; thread_id: number | null; title: string },
  reply: string,
  // A question its closing words raise as a card this turn: not one it settles.
  raised: string | null,
  actor: Actor,
) => Promise<void>;
let turnSettles: TurnSettles | null = null;
/** Who closes a session's open questions that its closing words show as settled (questions/follow.ts). */
export function onTurnSettles(handler: TurnSettles): void {
  turnSettles = handler;
}

async function raiseAsked(
  session: { id: number; thread_id: number | null; title: string },
  text: string,
  actor: Actor,
): Promise<boolean> {
  if (session.thread_id === null) return false;
  const rows = await operatorQuestionService.findForThreads([session.thread_id]);
  const since = Date.now() - ASKED_AGAIN_MS;
  if (
    rows.some(
      (q) =>
        q.status === 'answered' &&
        (q.answeredAt?.getTime() ?? 0) >= since &&
        sameQuestion(q.question, text),
    )
  )
    return false;
  // Already answered elsewhere in the chain: the session is told, not him.
  if (settleFirst && (await settleFirst(session, text, actor).catch(() => false))) return false;
  for (const q of rows)
    if (q.status === 'open' && q.session_id === session.id && fromReply(q))
      await operatorQuestionService.update(
        q.id,
        {
          status: 'withdrawn',
          outcome: 'Its session asked again; the newer question replaced it.',
        },
        actor,
      );
  await operatorQuestionService.create(
    {
      session_id: session.id,
      thread_id: session.thread_id,
      question: text,
      options: [],
      recommended: null,
      blocking: true,
      status: 'open',
      answer: null,
      answeredAt: null,
      outcome: null,
    },
    actor,
  );
  await threadService.announce(session.thread_id);
  const thread = await threadService.findById(session.thread_id);
  if (thread?.parent_id) await threadService.announce(thread.parent_id);
  return true;
}

/** A card made from a session's closing words, not asked through the question tool (which always gives options). */
export function fromReply(q: { session_id: number | null; options: unknown }): boolean {
  return q.session_id !== null && Array.isArray(q.options) && q.options.length === 0;
}

export const handoverService = {
  /**
   * A session's turn has ended and it is going idle: write down where it
   * stands and what it wants, and release anything parked until now. The
   * caller has already stored the reply as the session's last message.
   */
  async turnEnded(
    sessionId: number,
    input: { reply: string | null; failed: boolean },
    actor: Actor,
  ): Promise<void> {
    const session = await agentSessionService.findById(sessionId);
    if (!session) return;
    const events = await sessionEventService.findLatestForSession(sessionId, LOOK_BACK);
    const asked = events
      .filter((e) => PROMPT_EVENTS.has(e.type))
      .map((e) => (e.payload as { prompt?: unknown } | null)?.prompt)
      .find((p): p is string => typeof p === 'string' && promptKind(p) === 'typed');
    const facts: HandoverFacts = {
      lastAsk: asked ? clipLine(asked.trim()) : null,
      lastSaid: firstLine(input.reply),
      ...(await gitFacts(session.cwd, session.createdAt)),
    };
    // A need raised during the turn (a permission prompt) outlives the turn's
    // own words only if the turn did not end cleanly on something else.
    let read = needsFrom(input);
    // A merge conflict Mycroft could not rule on waits for the operator
    // whether or not the session's closing words read as a question.
    if (read.needs === 'nothing' && session.thread_id !== null) {
      const waiting = (await mergeConflictService.findForThread(session.thread_id)).find(
        (c) => c.state === 'open' && c.asked !== null && c.ruledBy === null && c.kept === null,
      );
      if (waiting)
        read = {
          needs: 'question',
          needsNote: clipLine(
            `Conflict #${waiting.id}: which side gives way? ${(waiting.asked ?? '').split('\n')[0]}`,
          ),
        };
    }
    // A question in its closing words becomes a card, so what it asks is on
    // screen and answered like any other; the card, not the session, is then
    // what waits on the operator.
    let raised: string | null = null;
    if (read.needs === 'question' && !input.failed) {
      const text = askedInReply(input.reply);
      raised = text || null;
      if (text) {
        // The check against earlier answers can take seconds; the turn's
        // record does not wait on it.
        void raiseAsked(session, text, actor).catch(() => undefined);
        read = { needs: 'nothing', needsNote: null };
      }
    }
    await agentSessionService.update(
      sessionId,
      { handover: facts, needs: read.needs, needsNote: read.needsNote },
      actor,
    );
    await parkedItemService.sessionWentIdle(sessionId, actor);
    // Its own open questions that what it says now shows as settled are
    // closed, so none waits on the operator for nothing. A model call: the
    // turn's record does not wait on it.
    if (!input.failed && input.reply && turnSettles)
      void turnSettles(session, input.reply, raised, actor).catch(() => undefined);
  },
};
