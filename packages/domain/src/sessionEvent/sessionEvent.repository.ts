import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { db } from '#db';
import { sessionEventRepositoryBase as base } from './sessionEvent.repository.base.js';
import { sessionEvent, type SessionEventRow } from './sessionEvent.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// sessionEvent table; override base methods by redefining them (base.method() delegates).

export const sessionEventRepository = {
  ...base,
  // -- custom queries below --
  /** Every event of one type in a session, oldest first. */
  findOfTypeForSession(sessionId: number, type: string): Promise<SessionEventRow[]> {
    return db
      .select()
      .from(sessionEvent)
      .where(and(eq(sessionEvent.session_id, sessionId), eq(sessionEvent.type, type)))
      .orderBy(asc(sessionEvent.id));
  },
  /** Every event of these types in these sessions, oldest first. */
  findOfTypesForSessions(sessionIds: number[], types: string[]): Promise<SessionEventRow[]> {
    if (sessionIds.length === 0) return Promise.resolve([]);
    return db
      .select()
      .from(sessionEvent)
      .where(and(inArray(sessionEvent.session_id, sessionIds), inArray(sessionEvent.type, types)))
      .orderBy(asc(sessionEvent.id));
  },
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
