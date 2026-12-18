import { and, asc, count, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { db } from '#db';
import { sessionEventRepositoryBase as base } from './sessionEvent.repository.base.js';
import { sessionEvent, type SessionEventRow } from './sessionEvent.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// sessionEvent table; override base methods by redefining them (base.method() delegates).

// The events that are a tool call: Claude Code's hook, and Mycroft's own
// harness for other models. Any other source that can report its tool calls
// records them as one of these, or adds its type here.
const COMMANDS = ['hook.PreToolUse', 'harness.tool'];
// Files a session writes standing notes or rules into, for itself or later sessions.
const NOTE_FILES = '(/memory/|/\\.claude/rules/|(^|/)(CLAUDE|AGENTS|MEMORY)(\\.local)?\\.md$)';
const toolName = sql<string>`${sessionEvent.payload}->>'tool_name'`;
const agentId = sql<string>`coalesce(${sessionEvent.payload}->>'agent_id', '')`;

export const sessionEventRepository = {
  ...base,
  // -- custom queries below --
  /** Every event of one type in a session, oldest first. */
  findOfTypeForSession(sessionId: number, type: string): Promise<SessionEventRow[]> {
    return db
      .select()
      .from(sessionEvent)
      .where(and(eq(sessionEvent.session_id, sessionId), eq(sessionEvent.type, type)))
      .orderBy(asc(sessionEvent.id));
  },
  /** Every event of these types in these sessions, oldest first. */
  findOfTypesForSessions(sessionIds: number[], types: string[]): Promise<SessionEventRow[]> {
    if (sessionIds.length === 0) return Promise.resolve([]);
    return db
      .select()
      .from(sessionEvent)
      .where(and(inArray(sessionEvent.session_id, sessionIds), inArray(sessionEvent.type, types)))
      .orderBy(asc(sessionEvent.id));
  },
  /**
   * What says which sub-agents these sessions started, oldest first: each
   * start and stop, and the tool calls that launched one.
   */
  /**
   * Tool calls in which these sessions wrote to a file that carries standing
   * notes or rules for later sessions: a memory folder, CLAUDE.md, AGENTS.md,
   * a rules folder. Oldest first.
   */
  findNoteWrites(sessionIds: number[]): Promise<SessionEventRow[]> {
    if (sessionIds.length === 0) return Promise.resolve([]);
    return db
      .select()
      .from(sessionEvent)
      .where(
        and(
          inArray(sessionEvent.session_id, sessionIds),
          eq(sessionEvent.type, 'hook.PreToolUse'),
          sql`${toolName} in ('Write', 'Edit', 'MultiEdit', 'NotebookEdit')`,
          sql`${sessionEvent.payload}->'tool_input'->>'file_path' ~* ${NOTE_FILES}`,
        ),
      )
      .orderBy(asc(sessionEvent.id));
  },
  findSubAgentEvents(sessionIds: number[]): Promise<SessionEventRow[]> {
    if (sessionIds.length === 0) return Promise.resolve([]);
    return db
      .select()
      .from(sessionEvent)
      .where(
        and(
          inArray(sessionEvent.session_id, sessionIds),
          or(
            inArray(sessionEvent.type, ['hook.SubagentStart', 'hook.SubagentStop']),
            and(eq(sessionEvent.type, 'hook.PreToolUse'), sql`${toolName} in ('Agent', 'Task')`),
          ),
        ),
      )
      .orderBy(asc(sessionEvent.id));
  },
  /** How many tool calls each of these sessions made, by the sub-agent that made them ('' for the session itself). */
  countCommands(
    sessionIds: number[],
  ): Promise<{ session_id: number | null; agent: string; calls: number }[]> {
    if (sessionIds.length === 0) return Promise.resolve([]);
    return db
      .select({ session_id: sessionEvent.session_id, agent: agentId, calls: count() })
      .from(sessionEvent)
      .where(
        and(inArray(sessionEvent.session_id, sessionIds), inArray(sessionEvent.type, COMMANDS)),
      )
      .groupBy(sessionEvent.session_id, agentId);
  },
  /** The latest tool calls of a session itself, or of one of its sub-agents, newest first. */
  findCommands(sessionId: number, agent: string, limit: number): Promise<SessionEventRow[]> {
    return db
      .select()
      .from(sessionEvent)
      .where(
        and(
          eq(sessionEvent.session_id, sessionId),
          inArray(sessionEvent.type, COMMANDS),
          sql`${agentId} = ${agent}`,
        ),
      )
      .orderBy(desc(sessionEvent.id))
      .limit(limit);
  },
  /** The latest tool call of each of these sessions. */
  findLatestCommands(sessionIds: number[]): Promise<SessionEventRow[]> {
    if (sessionIds.length === 0) return Promise.resolve([]);
    return db
      .selectDistinctOn([sessionEvent.session_id])
      .from(sessionEvent)
      .where(
        and(inArray(sessionEvent.session_id, sessionIds), inArray(sessionEvent.type, COMMANDS)),
      )
      .orderBy(sessionEvent.session_id, desc(sessionEvent.id));
  },
  /** The latest few tool calls of each of these sessions and of each of their sub-agents, newest first. */
  async findRecentCommands(
    sessionIds: number[],
    each: number,
  ): Promise<(SessionEventRow & { agent: string })[]> {
    if (sessionIds.length === 0) return [];
    const ranked = db
      .select({
        id: sessionEvent.id,
        agent: agentId.as('agent'),
        place:
          sql<number>`row_number() over (partition by ${sessionEvent.session_id}, ${agentId} order by ${sessionEvent.id} desc)`.as(
            'place',
          ),
      })
      .from(sessionEvent)
      .where(
        and(inArray(sessionEvent.session_id, sessionIds), inArray(sessionEvent.type, COMMANDS)),
      )
      .as('ranked');
    const rows = await db
      .select({ event: sessionEvent, agent: ranked.agent })
      .from(sessionEvent)
      .innerJoin(ranked, eq(ranked.id, sessionEvent.id))
      .where(sql`${ranked.place} <= ${each}`)
      .orderBy(desc(sessionEvent.id));
    return rows.map((r) => ({ ...r.event, agent: r.agent }));
  },
  /** The newest events of a session, newest first. */
  findLatestForSession(sessionId: number, limit: number): Promise<SessionEventRow[]> {
    return db
      .select()
      .from(sessionEvent)
      .where(eq(sessionEvent.session_id, sessionId))
      .orderBy(desc(sessionEvent.id))
      .limit(limit);
  },
};
