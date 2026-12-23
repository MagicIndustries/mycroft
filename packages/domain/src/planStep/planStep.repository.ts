import { asc, eq } from 'drizzle-orm';
import { db } from '#db';
import { planStepRepositoryBase as base } from './planStep.repository.base.js';
import { planStep, type PlanStepRow } from './planStep.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// planStep table; override base methods by redefining them (base.method() delegates).

export const planStepRepository = {
  ...base,
  // -- custom queries below --
  /** A plan's steps, in the order they were drafted. */
  findForPlan(planId: number): Promise<PlanStepRow[]> {
    return db
      .select()
      .from(planStep)
      .where(eq(planStep.plan_id, planId))
      .orderBy(asc(planStep.position), asc(planStep.id));
  },
  /** The step a thread was started for, if any. */
  async findByThread(threadId: number): Promise<PlanStepRow | undefined> {
    const [row] = await db.select().from(planStep).where(eq(planStep.thread_id, threadId)).limit(1);
    return row;
  },
};
