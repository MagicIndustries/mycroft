import { asc, eq } from 'drizzle-orm';
import { db } from '#db';
import { briefAmendment, type BriefAmendmentRow } from './briefAmendment.table.js';
import { briefAmendmentRepositoryBase as base } from './briefAmendment.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// briefAmendment table; override base methods by redefining them (base.method() delegates).

export const briefAmendmentRepository = {
  ...base,
  // -- custom queries below --
  /** What changed a brief since it was written, oldest first. */
  findForBrief(briefId: number): Promise<BriefAmendmentRow[]> {
    return db
      .select()
      .from(briefAmendment)
      .where(eq(briefAmendment.brief_id, briefId))
      .orderBy(asc(briefAmendment.id));
  },
};
