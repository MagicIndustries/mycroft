import { and, asc, eq } from 'drizzle-orm';
import { db } from '#db';
import { busMessageRepositoryBase as base } from './busMessage.repository.base.js';
import { busMessage, type BusMessageRow } from './busMessage.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// busMessage table; override base methods by redefining them (base.method() delegates).

export const busMessageRepository = {
  ...base,
  // -- custom queries below --
  /** Mail waiting for a session, in the order it was sent. */
  findQueuedFor(toSessionId: number): Promise<BusMessageRow[]> {
    return db
      .select()
      .from(busMessage)
      .where(and(eq(busMessage.toSession_id, toSessionId), eq(busMessage.status, 'queued')))
      .orderBy(asc(busMessage.id));
  },
};
