import { and, asc, desc, eq, inArray, isNotNull, isNull, or } from 'drizzle-orm';
import { db } from '#db';
import { busMessageRepositoryBase as base } from './busMessage.repository.base.js';
import { busMessage, type BusMessageRow } from './busMessage.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// busMessage table; override base methods by redefining them (base.method() delegates).

export const busMessageRepository = {
  ...base,
  // -- custom queries below --
  /** What these sessions sent to Mycroft of one kind (progress, questions), oldest first. */
  findOfKindFrom(sessionIds: number[], kind: BusMessageRow['kind']): Promise<BusMessageRow[]> {
    if (sessionIds.length === 0) return Promise.resolve([]);
    return db
      .select()
      .from(busMessage)
      .where(and(inArray(busMessage.fromSession_id, sessionIds), eq(busMessage.kind, kind)))
      .orderBy(asc(busMessage.id));
  },
  /** Mail still waiting to reach any of these sessions, oldest first. */
  findQueuedForSessions(sessionIds: number[]): Promise<BusMessageRow[]> {
    if (sessionIds.length === 0) return Promise.resolve([]);
    return db
      .select()
      .from(busMessage)
      .where(and(inArray(busMessage.toSession_id, sessionIds), eq(busMessage.status, 'queued')))
      .orderBy(asc(busMessage.id));
  },
  /** Mail waiting for a session, in the order it was sent. */
  findQueuedFor(toSessionId: number): Promise<BusMessageRow[]> {
    return db
      .select()
      .from(busMessage)
      .where(and(eq(busMessage.toSession_id, toSessionId), eq(busMessage.status, 'queued')))
      .orderBy(asc(busMessage.id));
  },
  /** Everything waiting for a session: what should reach it, and what is kept for its next turn. Oldest first. */
  findWaitingFor(toSessionId: number): Promise<BusMessageRow[]> {
    return db
      .select()
      .from(busMessage)
      .where(
        and(
          eq(busMessage.toSession_id, toSessionId),
          inArray(busMessage.status, ['queued', 'kept']),
        ),
      )
      .orderBy(asc(busMessage.id));
  },
  /** Every message one of these sessions sent to another session, oldest first. */
  findSentBy(sessionIds: number[]): Promise<BusMessageRow[]> {
    if (sessionIds.length === 0) return Promise.resolve([]);
    return db
      .select()
      .from(busMessage)
      .where(
        and(inArray(busMessage.fromSession_id, sessionIds), isNotNull(busMessage.toSession_id)),
      )
      .orderBy(asc(busMessage.id));
  },
  /**
   * Messages sessions sent to Mycroft itself that nobody has finished acting
   * on, oldest first (bridge/toldMycroft.ts): stored as waiting, and marked
   * delivered once they were dealt with.
   */
  findUnreadToMycroft(): Promise<BusMessageRow[]> {
    return db
      .select()
      .from(busMessage)
      .where(
        and(
          isNull(busMessage.toSession_id),
          eq(busMessage.kind, 'message'),
          eq(busMessage.status, 'queued'),
        ),
      )
      .orderBy(asc(busMessage.id));
  },
  /** The newest messages to or from a session, newest first. */
  findLatestForSession(sessionId: number, limit: number): Promise<BusMessageRow[]> {
    return db
      .select()
      .from(busMessage)
      .where(or(eq(busMessage.toSession_id, sessionId), eq(busMessage.fromSession_id, sessionId)))
      .orderBy(desc(busMessage.id))
      .limit(limit);
  },
};
