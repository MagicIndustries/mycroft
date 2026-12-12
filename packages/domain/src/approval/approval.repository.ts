import { asc, eq } from 'drizzle-orm';
import { db } from '#db';
import { approval, type ApprovalRow } from './approval.table.js';
import { approvalRepositoryBase as base } from './approval.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// approval table; override base methods by redefining them (base.method() delegates).

export const approvalRepository = {
  ...base,
  // -- custom queries below --
  /** Everything asked for and not yet answered, oldest first. */
  findPending(): Promise<ApprovalRow[]> {
    return db
      .select()
      .from(approval)
      .where(eq(approval.status, 'pending'))
      .orderBy(asc(approval.id));
  },
};
