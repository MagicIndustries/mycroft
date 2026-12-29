import { z } from 'zod';
import { AGENT_PURPOSE } from '../agentSession/agentSession.constants.js';
import { THREAD_RELATION } from '../thread/thread.constants.js';

// A question a session puts to the operator, as data: the question, its
// options, and for each option what Mycroft does when it is chosen. The
// console shows it as a card; the choice goes back without any model reading
// it on the way, and an option's action is carried out by Mycroft itself.

/**
 * The choices of the core's own questions. On finished work it could not
 * deliver: take it as delivered as it is, send it back with the operator's
 * notes, or leave it. On the thread handed over: merge it, change something,
 * or not now. On a step of its plan that failed or was set aside: try it
 * again, drop it and carry on with what does not depend on it, or stop the
 * plan.
 */
export const CORE_CHOICE = [
  'deliver',
  'send_back',
  'leave',
  'merge',
  'change',
  'not_now',
  'retry_step',
  'drop_step',
  'stop_plan',
] as const;
export type CoreChoice = (typeof CORE_CHOICE)[number];

/** What Mycroft does when an option is chosen. */
export const QuestionActionSchema = z.discriminatedUnion('do', [
  // The choice goes back to the session that asked (the default).
  z.object({ do: z.literal('reply') }),
  // Start a thread of its own, split out of the asking thread, with this prompt.
  z.object({
    do: z.literal('start_thread'),
    title: z.string().trim().min(1).max(80),
    ask: z.string().trim().min(1),
    relation: z.enum(THREAD_RELATION).default('blocking'),
    purpose: z.enum(AGENT_PURPOSE).optional(),
    model: z.string().trim().min(1).max(100).optional(),
    /** The asking session carries on the work itself with the new thread's result. */
    continue_with_result: z.boolean().optional(),
  }),
  // Say these words in another thread, as the operator's line there.
  z.object({
    do: z.literal('tell_thread'),
    /** The thread's number, or its title as the list shows it. */
    thread: z.string().trim().min(1),
    text: z.string().trim().min(1),
  }),
  // A piece of a list held for the operator (intake): start it, with the
  // operator's answer added to its ask.
  z.object({ do: z.literal('release_step'), plan: z.number().int(), step: z.string().min(1) }),
  // Or leave it out of the list.
  z.object({ do: z.literal('cancel_step'), plan: z.number().int(), step: z.string().min(1) }),
  // Built work the done gate could not deliver by itself: send it back with
  // the operator's notes, deliver it as it is, or leave it to them. Each
  // piece carries the number it was shown with, so an answer line that starts
  // with that number is for that piece alone (threads/delivery.service.ts).
  // A batch's delivered work: merge it (and deploy it to test), or not yet.
  // Each piece carries its number, as settle_delivery's do.
  z.object({
    do: z.literal('release_batch'),
    how: z.enum(['merge_deploy', 'merge', 'look']),
    items: z.array(z.object({ n: z.number().int(), thread_id: z.number().int() })).min(1),
    /**
     * Set on a "ready for you" question asked before the core's questions
     * had an action of their own (core_choice, below); still carried out for
     * those. It says which of its three
     * choices this is: merge what is delivered, change something (the
     * operator's next line becomes work), or not now. The core carries it
     * out and says what it did in the thread. `signature` is what the
     * handover stood on, so the same one is not made twice.
     */
    core: z.enum(['merge', 'change', 'not_now']).optional(),
    signature: z.string().max(2000).optional(),
  }),
  // Deploy a ref to these targets (the next environment up), for a thread.
  z.object({
    do: z.literal('deploy_to'),
    target_ids: z.array(z.number().int()).min(1),
    ref: z.string().min(1),
    thread_id: z.number().int(),
  }),
  // Delete a thread, everything under it and their history (the operator's
  // /delete, asked first). Carried out only on a question Mycroft asked.
  z.object({ do: z.literal('delete_thread'), thread_id: z.number().int() }),
  // A piece of work of a thread Mycroft's core speaks for stopped on this
  // question (domain core/core.service.ts): carry the piece on, in a fresh
  // piece of work, with `change` as what it is now to do. Without `change`
  // the piece is left set aside. Carried out only on a question Mycroft asked.
  z.object({
    do: z.literal('continue_work'),
    item: z.number().int(),
    change: z.string().trim().min(1).optional(),
  }),
  // A choice on a question Mycroft's core asks about a thread it speaks for
  // that is not about one piece of work (domain core/deliver.service.ts):
  // finished work it could not deliver, or the thread handed over, ready to
  // look at. The core carries the choice out and says in the thread what it
  // did. `signature` is what a handover stood on, so the same one is not made
  // twice. Carried out only on a question Mycroft asked.
  z.object({
    do: z.literal('core_choice'),
    about: z.enum(['delivery', 'handover', 'plan']),
    choice: z.enum(CORE_CHOICE),
    thread_id: z.number().int(),
    signature: z.string().max(2000).optional(),
    /** About a plan: the step that failed or was set aside (its row), and the piece of work that did it, so the same failure is asked about once. */
    step: z.number().int().optional(),
    work: z.number().int().nullable().optional(),
  }),
  z.object({
    do: z.literal('settle_delivery'),
    how: z.enum(['send_back', 'deliver', 'look']),
    items: z.array(z.object({ n: z.number().int(), thread_id: z.number().int() })).min(1),
    /** True on a question Mycroft's core asked before its questions had an action of their own (core_choice); still carried out for those. */
    core: z.boolean().optional(),
  }),
]);
export type QuestionAction = z.infer<typeof QuestionActionSchema>;

export const QuestionOptionSchema = z.object({
  label: z.string().trim().min(1).max(200),
  /** What choosing it means, when the label does not say it all. */
  detail: z.string().trim().max(2000).optional(),
  action: QuestionActionSchema.optional(),
});
export type QuestionOption = z.infer<typeof QuestionOptionSchema>;

/** A session asking the operator something. */
export const BridgeQuestionAskSchema = z.object({
  from: z.string().min(1),
  question: z.string().trim().min(1).max(4000),
  options: z.array(QuestionOptionSchema).min(1).max(8),
  /** The option it recommends, numbered from 1. */
  recommended: z.coerce.number().int().min(1).optional(),
  /** True when the session cannot go on until it is answered: it is then woken for the answer. */
  blocking: z.boolean().optional(),
});
export type BridgeQuestionAsk = z.infer<typeof BridgeQuestionAskSchema>;

/** The operator's answer: one of the options, numbered from 1, or their own words. */
export const QuestionAnswerSchema = z
  .object({
    option: z.coerce.number().int().min(1).optional(),
    text: z.string().trim().min(1).max(4000).optional(),
  })
  .refine((a) => a.option !== undefined || a.text !== undefined, {
    message: 'Choose an option or say something.',
  });
export type QuestionAnswer = z.infer<typeof QuestionAnswerSchema>;

/** A question as the console shows it. */
export const QuestionViewSchema = z.object({
  id: z.number().int(),
  question: z.string(),
  options: z.array(QuestionOptionSchema),
  recommended: z.number().int().nullable(),
  blocking: z.boolean(),
  status: z.enum(['open', 'answered', 'withdrawn']),
  answer: z.string().nullable(),
  outcome: z.string().nullable(),
});
export type QuestionView = z.infer<typeof QuestionViewSchema>;
export const QuestionAnsweredSchema = z.object({ ok: z.boolean(), message: z.string() });
export type QuestionAnswered = z.infer<typeof QuestionAnsweredSchema>;
