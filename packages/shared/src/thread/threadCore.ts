import { z } from 'zod';
import { DELIVERY_STAGE } from '../delivery/delivery.constants.js';
import { WORK_ITEM_STATE } from '../workItem/workItem.constants.js';

// The record of a thread Mycroft's core speaks for, as the console shows it:
// what the thread is for (its brief and what changed it) and its pieces of
// work. Read for one thread, on the server, so nothing is lost to a list's
// page size.

export const ThreadCoreViewSchema = z.object({
  /** What the work is and what the operator wants; null until the core has written one. */
  brief: z.object({ id: z.number().int(), summary: z.string(), wants: z.string() }).nullable(),
  /** What changed the brief since it was written, oldest first. */
  amendments: z.array(z.object({ id: z.number().int(), text: z.string() })),
  /** The thread's work items, oldest first. */
  items: z.array(
    z.object({
      id: z.number().int(),
      title: z.string(),
      state: z.enum(WORK_ITEM_STATE),
      /** The earlier item it took the place of. */
      replaces_id: z.number().int().nullable(),
      /** The thread its worker works in. */
      work_thread_id: z.number().int().nullable(),
      /** Why it stands as it does, in words: what it waits for, or what went wrong. */
      note: z.string().nullable(),
      /** When it ended, however it ended; null while it has not. */
      finished_at: z.string().nullable(),
    }),
  ),
  /**
   * Where the thread's finished work stands on its way to delivered, one for
   * each repo it changed: pushed, pull request, checks, review.
   */
  deliveries: z.array(
    z.object({
      id: z.number().int(),
      repo: z.string(),
      stage: z.enum(DELIVERY_STAGE),
      /** Where it stands, in a line: "pull request #12, checks running". */
      line: z.string(),
      prNumber: z.number().int().nullable(),
      prUrl: z.string().nullable(),
    }),
  ),
  /**
   * What each step of the thread's newest plan was asked to do and, once it
   * has one, what came of it; empty when the thread has no plan.
   */
  steps: z.array(
    z.object({
      plan_id: z.number().int(),
      key: z.string(),
      ask: z.string(),
      result: z.string().nullable(),
    }),
  ),
});
export type ThreadCoreView = z.infer<typeof ThreadCoreViewSchema>;

export const ThreadCoreQuerySchema = z.object({ thread_id: z.coerce.number().int() });
