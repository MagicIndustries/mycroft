import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from '#db';
import { planRepositoryBase as base } from './plan.repository.base.js';
import { plan, type PlanRow } from './plan.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// plan table; override base methods by redefining them (base.method() delegates).

export const planRepository = {
  ...base,
  // -- custom queries below --
  /** The thread's plan still in hand (running, or being checked), if any. */
  async findOpenForThread(threadId: number): Promise<PlanRow | undefined> {
    const [row] = await db
      .select()
      .from(plan)
      .where(and(eq(plan.thread_id, threadId), inArray(plan.status, ['running', 'checking'])))
      .orderBy(desc(plan.id))
      .limit(1);
    return row;
  },
  /** Every plan a thread has had, newest first. */
  findForThread(threadId: number): Promise<PlanRow[]> {
    return db.select().from(plan).where(eq(plan.thread_id, threadId)).orderBy(desc(plan.id));
  },
  /** Every plan still running. */
  findRunning(): Promise<PlanRow[]> {
    return db.select().from(plan).where(eq(plan.status, 'running'));
  },
  /** Each thread's newest plan, whatever its status. */
  async findLatestForThreads(ids: number[]): Promise<PlanRow[]> {
    if (ids.length === 0) return [];
    const rows = await db
      .select()
      .from(plan)
      .where(inArray(plan.thread_id, ids))
      .orderBy(desc(plan.id));
    const seen = new Set<number>();
    return rows.filter((r) => !seen.has(r.thread_id) && seen.add(r.thread_id));
  },
};
