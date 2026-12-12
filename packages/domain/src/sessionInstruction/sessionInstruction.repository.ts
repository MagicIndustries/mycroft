import { eq } from 'drizzle-orm';
import { db } from '#db';
import { sessionInstruction, type SessionInstructionRow } from './sessionInstruction.table.js';
import { sessionInstructionRepositoryBase as base } from './sessionInstruction.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// sessionInstruction table; override base methods by redefining them (base.method() delegates).

export const sessionInstructionRepository = {
  ...base,
  // -- custom queries below --
  /** Everything one session has been given or has asked for. */
  findForSession: (session_id: number): Promise<SessionInstructionRow[]> =>
    db.select().from(sessionInstruction).where(eq(sessionInstruction.session_id, session_id)),
};
