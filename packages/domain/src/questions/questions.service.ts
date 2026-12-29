import { createSystemActor, type Actor } from '@hodor/core';
import type {
  BridgeQuestionAsk,
  QuestionAction,
  QuestionAnswer,
  QuestionAnswered,
  QuestionOption,
} from '@app/shared/operatorQuestion/question.js';
import { alerts } from '#providers';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { bridgeService } from '../bridge/bridge.service.js';
import { busMessageService } from '../busMessage/busMessage.service.js';
import { routesService } from '../messaging/routes.service.js';
import { operatorQuestionService } from '../operatorQuestion/operatorQuestion.service.js';
import { noteOwn } from '../orchestrator/own.js';
import { threadService } from '../thread/thread.service.js';
import { plansService } from '../threads/plans.service.js';
import { deleteQuestion, deleteTree, treeOf, unsavedWork } from '../threads/halt.js';
import {
  onDeleteAsked,
  onTypedAnswer,
  splitOff,
  threadsService,
} from '../threads/threads.service.js';
import { onReplyQuestion, onTurnSettles } from '../handover/handover.service.js';
import { replySettles, sessionGone } from './follow.js';
import { settledBy, shareAnswer, tellSettled } from './settled.js';
import { optionsOf } from './view.js';

// A question a session puts to the operator, carried as data. Nothing reads it
// on the way: the console shows it as a card, the operator picks an option or
// types an answer, and Mycroft does what the option says (start a thread, pass
// words to another thread) itself. The answer goes back to the session that
// asked; it is woken for it only when it said it is blocked until answered
// (the "answer" routing rule), otherwise it gets it with its next turn.

type Row = NonNullable<Awaited<ReturnType<typeof operatorQuestionService.findById>>>;

type Carried = Extract<
  QuestionAction,
  { do: 'settle_delivery' | 'release_batch' | 'deploy_to' | 'continue_work' | 'core_choice' }
>;
type Carrier = (action: Carried, typed: string | undefined, actor: Actor) => Promise<string>;
const carriers = new Map<Carried['do'], Carrier>();
/** Who carries out an action whose work lives elsewhere (the done gate, a batch's release). */
export function onQuestionAction<D extends Carried['do']>(
  what: D,
  handler: (
    action: Extract<Carried, { do: D }>,
    typed: string | undefined,
    actor: Actor,
  ) => Promise<string>,
): void {
  carriers.set(what, handler as Carrier);
}
/** The done gate says how built work is sent back or delivered when the operator answers. */
export function onSettleDelivery(
  handler: (
    action: Extract<Carried, { do: 'settle_delivery' }>,
    typed: string | undefined,
    actor: Actor,
  ) => Promise<string>,
): void {
  onQuestionAction('settle_delivery', handler);
}

// Words typed in answer to a question Mycroft's core asked about a piece of
// its work are the core's to read first: they may pick a choice, ask for
// something else, or be a question back, which leaves the question open
// (core/core.service.ts registers itself). What it returns is said to the
// operator and the question is left as it is; null lets the words answer the
// question here as any other typed answer does.
type CoreTyped = (row: Row, text: string, actor: Actor) => Promise<QuestionAnswered | null>;
let coreTyped: CoreTyped | null = null;
export function onCoreAskTyped(handler: CoreTyped): void {
  coreTyped = handler;
}

/** Whether an option's action is one only Mycroft's core offers, in a thread it speaks for. */
const isCoreAction = (action: QuestionAction | undefined): boolean =>
  action?.do === 'continue_work' ||
  action?.do === 'core_choice' ||
  (action?.do === 'settle_delivery' && action.core === true) ||
  (action?.do === 'release_batch' && action.core !== undefined);

/**
 * Whether a question is one Mycroft's core asked in a thread it speaks for:
 * about a piece of its work, about finished work it could not deliver, or the
 * thread handed over to the operator ("ready for you").
 */
export const isCoreAsk = (row: { session_id: number | null; options: unknown }): boolean =>
  row.session_id === null &&
  Array.isArray(row.options) &&
  (row.options as QuestionOption[]).some((o) => isCoreAction(o.action));

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  if (!system) system = createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

/** Do what a chosen option says. Returns a sentence on what was done, or null for a plain reply. */
async function carryOut(
  action: QuestionAction | undefined,
  row: Row,
  actor: Actor,
  // The operator's own words, apart from the option's label.
  typed?: string,
): Promise<string | null> {
  if (!action || action.do === 'reply') return null;
  if (
    action.do === 'settle_delivery' ||
    action.do === 'release_batch' ||
    action.do === 'deploy_to' ||
    action.do === 'continue_work' ||
    action.do === 'core_choice'
  ) {
    // Only on Mycroft's own question: a session cannot offer to redirect the core's work.
    if (action.do === 'continue_work' && row.session_id !== null)
      return 'Only Mycroft can offer to carry a piece of its work on.';
    if (isCoreAction(action) && row.session_id !== null) return 'Only Mycroft can offer that.';
    const carry = carriers.get(action.do);
    return carry ? carry(action, typed, actor) : 'Nothing is set up to carry this out.';
  }
  const asking = row.thread_id === null ? undefined : await threadService.findById(row.thread_id);
  if (action.do === 'start_thread') {
    if (!asking) return 'Could not start the thread: the question belongs to no thread.';
    const child = await splitOff(
      asking,
      {
        relation: action.relation,
        // The operator chose it, so it is theirs, like a split they made.
        by: 'operator',
        why: `Chosen in answer to: ${row.question.split('\n')[0]}`,
        title: action.title,
        prompt: action.ask,
        carried: [],
        model: action.model ?? null,
        session_id: row.session_id,
        purpose: action.purpose ?? null,
        resultWakes: action.continue_with_result === true,
      },
      actor,
    );
    return `Mycroft started the thread "${child.title}" for it.`;
  }
  if (action.do === 'delete_thread') {
    // Only on Mycroft's own question: a session cannot offer to delete a thread.
    if (row.session_id !== null) return 'Only Mycroft can offer to delete a thread.';
    const doomed = await threadService.findById(action.thread_id);
    if (!doomed) return 'It is already gone.';
    const removed = await deleteTree(doomed, actor);
    await threadService.announce(0);
    return `Deleted "${doomed.title}"${removed > 1 ? ` and the ${removed - 1} thread${removed === 2 ? '' : 's'} under it` : ''}, with their history.`;
  }
  if (action.do === 'release_step')
    return plansService.release(action.plan, action.step, row.answer ?? '', actor);
  if (action.do === 'cancel_step') return plansService.cancelStep(action.plan, action.step, actor);
  // tell_thread: the operator's words in another thread, as if typed there.
  const byNumber = /^\d+$/.test(action.thread) ? Number(action.thread) : null;
  const target =
    byNumber !== null
      ? await threadService.findById(byNumber)
      : await threadService.findOne({ title: action.thread });
  if (!target) return `Could not pass it on: there is no thread "${action.thread}".`;
  const said = await threadsService.say({ text: action.text, thread_id: target.id }, actor);
  return `Mycroft passed it on to "${target.title}": ${said.message}`;
}

export const questionsService = {
  /** A session asks the operator something. Null when nothing live answers to the session. */
  async ask(input: BridgeQuestionAsk): Promise<{ ok: boolean; text: string } | null> {
    const session = await agentSessionService.resolveLive(input.from);
    if (!session) return null;
    const actor = await systemActor();
    // Already answered elsewhere in the chain: it gets his answer, he is not asked again.
    if (session.thread_id !== null) {
      const found = await settledBy(session.thread_id, input.question).catch(() => null);
      if (found) {
        await tellSettled(
          { id: session.id, thread_id: session.thread_id },
          input.question,
          found,
          actor,
          false,
        );
        return {
          ok: true,
          text: `Not asked: the operator already answered this in "${found.decision.where}": "${found.decision.answer}". ${found.tell} Go on with that; ask again only if your question is truly different, and say how.`,
        };
      }
    }
    const recommended =
      input.recommended !== undefined && input.recommended <= input.options.length
        ? String(input.recommended)
        : null;
    const row = await operatorQuestionService.create(
      {
        session_id: session.id,
        thread_id: session.thread_id,
        question: input.question,
        options: input.options,
        recommended,
        blocking: input.blocking === true,
        status: 'open',
        answer: null,
        answeredAt: null,
        outcome: null,
      },
      actor,
    );
    // On record as the session's own message, like its reports.
    await busMessageService.create(
      {
        fromSession_id: session.id,
        toSession_id: null,
        kind: 'question',
        body: input.question,
        status: 'delivered',
        deliveredAt: new Date(),
      },
      actor,
    );
    // Blocked on it: the session's turn is held open a little when it ends, so
    // a quick answer lands without restarting it.
    if (row.blocking) await agentSessionService.update(session.id, { awaitingReply: true }, actor);
    await alerts
      .send({ kind: 'question', title: `${session.title} asks you`, body: input.question })
      .catch(() => undefined);
    if (session.thread_id !== null) {
      await threadService.announce(session.thread_id);
      const thread = await threadService.findById(session.thread_id);
      if (thread?.parent_id) await threadService.announce(thread.parent_id);
    }
    await agentSessionService.announce(session.id);
    return {
      ok: true,
      text: row.blocking
        ? `Asked (question ${row.id}). End your turn now: the operator's answer comes back to you as a message, and you are woken for it.`
        : `Asked (question ${row.id}). Carry on with whatever does not depend on it. If the operator picks an option with an action, Mycroft carries it out; the answer reaches you with your next turn.`,
    };
  },

  /** The operator answers a question: an option, or their own words. */
  async answer(id: number, input: QuestionAnswer, actor: Actor): Promise<QuestionAnswered | null> {
    const row = await operatorQuestionService.findById(id);
    if (!row) return null;
    if (row.status !== 'open')
      return { ok: false, message: `That question was already ${row.status}.` };
    const options = optionsOf(row);
    const chosen = input.option === undefined ? undefined : options[input.option - 1];
    if (input.option !== undefined && !chosen)
      return { ok: false, message: 'There is no such option.' };
    // Words alone, on a question the core asked: the core reads them first.
    if (!chosen && input.text && coreTyped && isCoreAsk(row)) {
      const read = await coreTyped(row, input.text, actor);
      if (read) return read;
    }
    const answer = chosen
      ? `${chosen.label}${input.text ? `: ${input.text}` : ''}`
      : (input.text ?? '');
    // Marked answered before anything is carried out, so a second click does nothing twice.
    await operatorQuestionService.update(
      id,
      { status: 'answered', answer, answeredAt: new Date() },
      actor,
    );
    // Words alone, on a question that holds a piece of a list: they release it.
    // On built work waiting to be delivered: they send it back with those notes,
    // or, line by line, do what each numbered line says.
    const action =
      chosen?.action ??
      (input.text
        ? options.find(
            (o) =>
              o.action?.do === 'release_step' ||
              // A plain yes to "delete this thread?"; any other words delete nothing.
              (o.action?.do === 'delete_thread' &&
                /^\s*(y|yes|delete( it)?( all)?|do it)\s*[.!]*\s*$/i.test(input.text ?? '')) ||
              (o.action?.do === 'settle_delivery' && o.action.how === 'send_back') ||
              (o.action?.do === 'release_batch' && o.action.how === 'merge_deploy'),
          )?.action
        : undefined);
    const outcome = await carryOut(action, { ...row, answer }, actor, input.text).catch(
      (error: unknown) =>
        `Could not carry it out: ${error instanceof Error ? error.message : String(error)}`,
    );
    if (outcome) await operatorQuestionService.update(id, { outcome }, actor);

    // Back to the session that asked, by the "answer" rule.
    // A question Mycroft asked itself (a held piece of a list) has no session to tell.
    let told =
      row.session_id === null ? '' : 'The session that asked is gone, so the answer stays here.';
    let toldSession = row.session_id;
    if (row.session_id !== null) {
      // A session replaced by a fresh one since it asked: the answer goes to the replacement.
      const session = await agentSessionService.current(row.session_id);
      if (session) {
        const delivery = await routesService.deliveryFor('answer', null, {
          working: session.state === 'working',
          asked: row.blocking,
        });
        const sent = await bridgeService.sendFromMycroft(
          session.id,
          [
            `Mycroft: the operator answered your question ${id} ("${row.question.split('\n')[0]}"): ${answer}`,
            outcome ?? '',
          ]
            .filter(Boolean)
            .join('\n'),
          actor,
          { delivery, kind: 'answer' },
        );
        const who =
          session.id === row.session_id
            ? 'The session that asked'
            : 'The fresh session that took over from the one that asked';
        if (sent) toldSession = session.id;
        told = !sent
          ? told
          : delivery === 'keep'
            ? `${who} gets it with its next turn.`
            : `Sent to ${who.charAt(0).toLowerCase()}${who.slice(1)}.`;
      }
    }
    void shareAnswer({ ...row, session_id: toldSession }, answer, actor).catch(() => undefined);
    void noteOwn({
      kind: 'answer_question',
      thread_id: row.thread_id,
      session_id: row.session_id,
      summary: `The operator answered question ${id}: ${answer}${outcome ? `. ${outcome}` : ''}`,
    });
    if (row.thread_id !== null) {
      await threadService.announce(row.thread_id);
      const thread = await threadService.findById(row.thread_id);
      if (thread?.parent_id) await threadService.announce(thread.parent_id);
    }
    return { ok: true, message: [outcome, told].filter(Boolean).join(' ') };
  },
};

// A question in a session's closing words that an earlier answer settles.
onReplyQuestion(async (session, text, actor) => {
  if (session.thread_id === null) return false;
  const found = await settledBy(session.thread_id, text);
  if (!found) return false;
  await tellSettled(session, text, found, actor);
  return true;
});

// A session's closing words close its own questions they show as settled.
onTurnSettles(replySettles);

// A session that ends with nobody taking over withdraws what it asked.
bridgeService.onGone(sessionGone);

// A line typed in the thread answers it as typed words do in the card.
onTypedAnswer(async (id, option, text, actor) => {
  const done = await questionsService.answer(
    id,
    { ...(option ? { option } : {}), ...(text ? { text } : {}) },
    actor,
  );
  return done?.ok ? done.message || 'Answered.' : (done?.message ?? 'That question is gone.');
});

// The operator's /delete: asked once, in the yellow box, with what would be
// lost, and carried out by Mycroft on a yes (carryOut, delete_thread).
onDeleteAsked(async (thread, actor) => {
  for (const q of await operatorQuestionService.findOpenForThread(thread.id))
    if ((q.options as QuestionOption[]).some((o) => o.action?.do === 'delete_thread'))
      await operatorQuestionService.update(
        q.id,
        { status: 'withdrawn', outcome: 'Asked again.' },
        actor,
      );
  const tree = await treeOf(thread);
  const unsaved = await unsavedWork(tree.map((t) => t.id));
  await operatorQuestionService.create(
    {
      session_id: null,
      thread_id: thread.id,
      question: deleteQuestion(thread.title, tree, unsaved),
      options: [
        { label: 'Delete it all', action: { do: 'delete_thread', thread_id: thread.id } },
        { label: 'Keep it', detail: 'Nothing is deleted.' },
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
  await threadService.announce(thread.id);
});
