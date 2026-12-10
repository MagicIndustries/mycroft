import { eq } from 'drizzle-orm';
import { db } from '#db';
import { sessionReadRepositoryBase as base } from './sessionRead.repository.base.js';
import { sessionRead, type SessionReadRow } from './sessionRead.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// sessionRead table; override base methods by redefining them (base.method() delegates).

export const sessionReadRepository = {
  ...base,
  // -- custom queries below --
  /** One person's read markers, one per session they have opened. */
  findForUser(userId: number): Promise<SessionReadRow[]> {
    return db.select().from(sessionRead).where(eq(sessionRead.user_id, userId));
  },
};
