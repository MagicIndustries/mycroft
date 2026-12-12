import { asc } from 'drizzle-orm';
import { db } from '#db';
import { connection, type ConnectionRow } from './connection.table.js';
import { connectionRepositoryBase as base } from './connection.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// connection table; override base methods by redefining them (base.method() delegates).

export const connectionRepository = {
  ...base,
  // -- custom queries below --
  /** Every connection, by name. */
  findAll: (): Promise<ConnectionRow[]> =>
    db.select().from(connection).orderBy(asc(connection.name)),
};
