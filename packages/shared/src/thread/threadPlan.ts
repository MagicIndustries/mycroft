import { z } from 'zod';
import { PLAN_STATUS } from '../plan/plan.constants.js';
import { PLAN_STEP_STATE } from '../planStep/planStep.constants.js';

/** A thread's plan as the console shows it: its steps, their order and where each stands. */
export const ThreadPlanViewSchema = z.object({
  id: z.number().int(),
  status: z.enum(PLAN_STATUS),
  /** Why the work was split this way, in the drafting session's words. */
  reason: z.string().nullable(),
  steps: z.array(
    z.object({
      key: z.string(),
      title: z.string(),
      state: z.enum(PLAN_STEP_STATE),
      dependsOn: z.array(z.string()),
      purpose: z.string().nullable(),
      threadId: z.number().int().nullable(),
      threadTitle: z.string().nullable(),
      /** What the step asks for, in full. */
      detail: z.string().nullable(),
      /** What it came to, once it has finished. */
      result: z.string().nullable(),
    }),
  ),
});
export type ThreadPlanView = z.infer<typeof ThreadPlanViewSchema>;

export const ThreadPlanQuerySchema = z.object({ thread_id: z.coerce.number().int() });
/** The answer: the thread's newest plan, or none. */
export const ThreadPlanAnswerSchema = z.object({ plan: ThreadPlanViewSchema.nullable() });
