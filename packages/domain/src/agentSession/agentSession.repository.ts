import { and, asc, eq, inArray, max, ne } from 'drizzle-orm';
import { db } from '#db';
import { agentSessionRepositoryBase as base } from './agentSession.repository.base.js';
import { agentSession, type AgentSessionRow } from './agentSession.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// agentSession table; override base methods by redefining them (base.method() delegates).

export const agentSessionRepository = {
  ...base,
  // -- custom queries below --
  /** Every session still on the board, in board order: ended ones stay until archived. */
  findBoard(): Promise<AgentSessionRow[]> {
    return db
      .select()
      .from(agentSession)
      .where(eq(agentSession.archived, false))
      .orderBy(asc(agentSession.position), asc(agentSession.id));
  },
  /** The next free place on the board: after everything that has ever been on it. */
  async nextPosition(): Promise<number> {
    const [row] = await db.select({ last: max(agentSession.position) }).from(agentSession);
    return (row?.last ?? 0) + 1;
  },
  /** Every session started for these threads, oldest first. */
  findForThreads(ids: number[]): Promise<AgentSessionRow[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return db
      .select()
      .from(agentSession)
      .where(inArray(agentSession.thread_id, ids))
      .orderBy(asc(agentSession.id));
  },
  /** Every session that has not ended, oldest first. */
  /** Claude Code sessions that are not archived: the ones that keep a record tokens can be read from. */
  findCountable(): Promise<AgentSessionRow[]> {
    return db
      .select()
      .from(agentSession)
      .where(and(eq(agentSession.kind, 'claude_code'), eq(agentSession.archived, false)));
  },
  findLive(): Promise<AgentSessionRow[]> {
    return db
      .select()
      .from(agentSession)
      .where(ne(agentSession.state, 'ended'))
      .orderBy(asc(agentSession.id));
  },
};
