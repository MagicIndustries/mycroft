import { asc, eq } from 'drizzle-orm';
import { db } from '#db';
import { workRequest, type WorkRequestRow } from './workRequest.table.js';
import { workRequestRepositoryBase as base } from './workRequest.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// workRequest table; override base methods by redefining them (base.method() delegates).

export const workRequestRepository = {
  ...base,
  // -- custom queries below --
  /** Requests waiting for the operator's answer, oldest first. */
  findHeld: (): Promise<WorkRequestRow[]> =>
    db.select().from(workRequest).where(eq(workRequest.state, 'held')).orderBy(asc(workRequest.id)),
};
