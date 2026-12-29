import { z } from 'zod';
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
