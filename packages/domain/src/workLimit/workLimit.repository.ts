import { asc } from 'drizzle-orm';
import { db } from '#db';
import { workLimit, type WorkLimitRow } from './workLimit.table.js';
import { workLimitRepositoryBase as base } from './workLimit.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// workLimit table; override base methods by redefining them (base.method() delegates).

export const workLimitRepository = {
  ...base,
  // -- custom queries below --
  /** Every limit, oldest first. */
  findAll: (): Promise<WorkLimitRow[]> => db.select().from(workLimit).orderBy(asc(workLimit.id)),
};
