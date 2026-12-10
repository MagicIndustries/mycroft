import { asc, ne } from 'drizzle-orm';
import { db } from '#db';
import { agentSessionRepositoryBase as base } from './agentSession.repository.base.js';
import { agentSession, type AgentSessionRow } from './agentSession.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// agentSession table; override base methods by redefining them (base.method() delegates).

export const agentSessionRepository = {
  ...base,
  // -- custom queries below --
  /** Every session that has not ended, oldest first. */
  findLive(): Promise<AgentSessionRow[]> {
    return db
      .select()
      .from(agentSession)
      .where(ne(agentSession.state, 'ended'))
      .orderBy(asc(agentSession.id));
  },
};
