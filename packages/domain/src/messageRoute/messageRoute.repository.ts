import { asc, eq } from 'drizzle-orm';
import { db } from '#db';
import { messageRouteRepositoryBase as base } from './messageRoute.repository.base.js';
import { messageRoute, type MessageRouteRow } from './messageRoute.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// messageRoute table; override base methods by redefining them (base.method() delegates).

export const messageRouteRepository = {
  ...base,
  // -- custom queries below --
  /** The rules in force, oldest first. */
  findActive: (): Promise<MessageRouteRow[]> =>
    db
      .select()
      .from(messageRoute)
      .where(eq(messageRoute.status, 'active'))
      .orderBy(asc(messageRoute.id)),
};
