import { desc } from 'drizzle-orm';
import { db } from '#db';
import { decision, type DecisionRow } from './decision.table.js';
import { decisionRepositoryBase as base } from './decision.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// decision table; override base methods by redefining them (base.method() delegates).

export const decisionRepository = {
  ...base,
  // -- custom queries below --
  /** Every decision, newest first. */
  findAll: (): Promise<DecisionRow[]> => db.select().from(decision).orderBy(desc(decision.id)),
};
