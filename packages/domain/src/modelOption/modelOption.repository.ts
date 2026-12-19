import { asc, eq } from 'drizzle-orm';
import { db } from '#db';
import { modelOptionRepositoryBase as base } from './modelOption.repository.base.js';
import { modelOption, type ModelOptionRow } from './modelOption.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// modelOption table; override base methods by redefining them (base.method() delegates).

export const modelOptionRepository = {
  ...base,
  // -- custom queries below --
  /** The models the router may choose from, in a stable order. */
  /** Every model, enabled or not, oldest first. */
  findAll: (): Promise<ModelOptionRow[]> =>
    db.select().from(modelOption).orderBy(asc(modelOption.id)),
  findEnabled(): Promise<ModelOptionRow[]> {
    return db
      .select()
      .from(modelOption)
      .where(eq(modelOption.enabled, true))
      .orderBy(asc(modelOption.id));
  },
};
