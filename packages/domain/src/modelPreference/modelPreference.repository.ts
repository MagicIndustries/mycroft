import { asc, count, eq } from 'drizzle-orm';
import { db } from '#db';
import { modelPreference, type ModelPreferenceRow } from './modelPreference.table.js';
import { modelPreferenceRepositoryBase as base } from './modelPreference.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// modelPreference table; override base methods by redefining them (base.method() delegates).

export const modelPreferenceRepository = {
  ...base,
  // -- custom queries below --
  /** Every preference, by purpose then tier. */
  findAll: (): Promise<ModelPreferenceRow[]> =>
    db
      .select()
      .from(modelPreference)
      .orderBy(asc(modelPreference.purpose), asc(modelPreference.tier), asc(modelPreference.id)),
  /** How many starting preferences there are, retired ones included. */
  async everSeeded(): Promise<number> {
    const [row] = await db
      .select({ n: count() })
      .from(modelPreference)
      .where(eq(modelPreference.source, 'seed'));
    return row?.n ?? 0;
  },
};
