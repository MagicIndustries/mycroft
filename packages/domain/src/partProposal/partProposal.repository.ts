import { asc, eq } from 'drizzle-orm';
import { db } from '#db';
import { partProposal, type PartProposalRow } from './partProposal.table.js';
import { partProposalRepositoryBase as base } from './partProposal.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// partProposal table; override base methods by redefining them (base.method() delegates).

export const partProposalRepository = {
  ...base,
  // -- custom queries below --
  /** Proposals waiting for the operator's answer, oldest first. */
  findHeld: (): Promise<PartProposalRow[]> =>
    db
      .select()
      .from(partProposal)
      .where(eq(partProposal.state, 'held'))
      .orderBy(asc(partProposal.id)),
};
