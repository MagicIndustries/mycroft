import { asc, desc, eq } from 'drizzle-orm';
import { db } from '#db';
import { modelTrial, type ModelTrialRow } from './modelTrial.table.js';
import { modelTrialRepositoryBase as base } from './modelTrial.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// modelTrial table; override base methods by redefining them (base.method() delegates).

export const modelTrialRepository = {
  ...base,
  // -- custom queries below --
  /** Every answer of one comparison, in the order they came. */
  findForRun: (run: string): Promise<ModelTrialRow[]> =>
    db.select().from(modelTrial).where(eq(modelTrial.run, run)).orderBy(asc(modelTrial.id)),
  /** The comparison most recently started; undefined when there has been none. */
  async latestRun(): Promise<string | undefined> {
    const [row] = await db
      .select({ run: modelTrial.run })
      .from(modelTrial)
      .orderBy(desc(modelTrial.id))
      .limit(1);
    return row?.run;
  },
};
