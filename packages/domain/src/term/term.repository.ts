import { asc } from 'drizzle-orm';
import { db } from '#db';
import { termRepositoryBase as base } from './term.repository.base.js';
import { term, type TermRow } from './term.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// term table; override base methods by redefining them (base.method() delegates).

export const termRepository = {
  ...base,
  // -- custom queries below --
  /** Every term, in the order they were made. */
  findAll: (): Promise<TermRow[]> => db.select().from(term).orderBy(asc(term.id)),
};
