import { and, desc, eq, isNull } from 'drizzle-orm';
import { db } from '#db';
import { sessionReplacementRepositoryBase as base } from './sessionReplacement.repository.base.js';
import { sessionReplacement, type SessionReplacementRow } from './sessionReplacement.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// sessionReplacement table; override base methods by redefining them (base.method() delegates).

export const sessionReplacementRepository = {
  ...base,
  // -- custom queries below --
  /** The newest replacement of this session that was started and has not yet been heard from. */
  async findPendingFrom(fromSessionId: number): Promise<SessionReplacementRow | undefined> {
    const rows = await db
      .select()
      .from(sessionReplacement)
      .where(
        and(
          eq(sessionReplacement.fromSession_id, fromSessionId),
          eq(sessionReplacement.outcome, 'started'),
          isNull(sessionReplacement.toSession_id),
        ),
      )
      .orderBy(desc(sessionReplacement.id))
      .limit(1);
    return rows[0];
  },
};
