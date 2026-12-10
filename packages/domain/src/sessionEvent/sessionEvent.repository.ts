import { desc, eq } from 'drizzle-orm';
import { db } from '#db';
import { sessionEventRepositoryBase as base } from './sessionEvent.repository.base.js';
import { sessionEvent, type SessionEventRow } from './sessionEvent.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// sessionEvent table; override base methods by redefining them (base.method() delegates).

export const sessionEventRepository = {
  ...base,
  // -- custom queries below --
  /** The newest events of a session, newest first. */
  findLatestForSession(sessionId: number, limit: number): Promise<SessionEventRow[]> {
    return db
      .select()
      .from(sessionEvent)
      .where(eq(sessionEvent.session_id, sessionId))
      .orderBy(desc(sessionEvent.id))
      .limit(limit);
  },
};
