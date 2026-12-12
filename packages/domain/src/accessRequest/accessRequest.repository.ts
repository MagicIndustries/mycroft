import { asc, eq } from 'drizzle-orm';
import { db } from '#db';
import { accessRequest, type AccessRequestRow } from './accessRequest.table.js';
import { accessRequestRepositoryBase as base } from './accessRequest.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// accessRequest table; override base methods by redefining them (base.method() delegates).

export const accessRequestRepository = {
  ...base,
  // -- custom queries below --
  /** Everything asked for and not yet answered, oldest first. */
  findPending(): Promise<AccessRequestRow[]> {
    return db
      .select()
      .from(accessRequest)
      .where(eq(accessRequest.status, 'pending'))
      .orderBy(asc(accessRequest.id));
  },
};
