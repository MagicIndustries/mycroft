import type { Actor } from '@hodor/core';
import type {
  Board,
  NeedClass,
  NeedItem,
  SessionPark,
} from '@app/shared/agentSession/agentSession.schemas.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { claudeCode } from '../bridge/claudeCode.js';
import { parkedItemService } from '../parkedItem/parkedItem.service.js';
import { sessionReadService } from '../sessionRead/sessionRead.service.js';

// What the operator's console shows beyond the records themselves: the board
// in its fixed order, and the one queue of things that need a person.
//
// The queue's rule, in full: a session is in it only when it is waiting on the
// operator (blocked on a permission, asked a question, or failed), and a
// parked note is in it only once its trigger has happened. It is ordered by
// class, then by how long each has waited. Nothing else puts anything in it.

const ORDER: Record<NeedClass, number> = { blocked: 0, waiting: 1, parked: 2 };

const REASON = {
  permission: 'Blocked until you allow something',
  question: 'Asked you a question',
  failure: 'Its last turn failed',
  session_idle: 'You parked this until the session went idle',
  next_day: 'You parked this for the next day',
} as const;

/** Midnight today, by this server's clock: the "next day" trigger's boundary. */
function startOfToday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export const consoleService = {
  async board(actor: Actor): Promise<Board> {
    const [sessions, reads, parked] = await Promise.all([
      agentSessionService.findBoard(),
      sessionReadService.findForUser(actor.id),
      parkedItemService.findOpen(),
    ]);
    const seen = new Map(reads.map((r) => [r.session_id, r.seenAt]));
    const byId = new Map(sessions.map((s) => [s.id, s]));

    const needs: NeedItem[] = [];
    for (const session of sessions) {
      if (session.needs === 'nothing' || session.state === 'ended') continue;
      needs.push({
        key: `s${session.id}`,
        class: session.needs === 'permission' ? 'blocked' : 'waiting',
        session_id: session.id,
        title: session.title,
        reason: REASON[session.needs],
        detail: session.needsNote,
        since: session.needsSince ?? session.updatedAt,
        parked_id: null,
      });
    }
    const today = startOfToday();
    for (const item of parked) {
      const due = item.status === 'due' || (item.trigger === 'next_day' && item.createdAt < today);
      const session = byId.get(item.session_id);
      if (!due || !session) continue;
      needs.push({
        key: `p${item.id}`,
        class: 'parked',
        session_id: session.id,
        title: session.title,
        reason: REASON[item.trigger],
        detail: item.note,
        since: item.dueAt ?? today,
        parked_id: item.id,
      });
    }
    needs.sort((a, b) => ORDER[a.class] - ORDER[b.class] || a.since.getTime() - b.since.getTime());
    return {
      sessions: sessions.map((s) => ({ ...s, seenAt: seen.get(s.id) ?? null })),
      needs,
    };
  },

  /** This person is looking at the session now. Null when there is no such session. */
  async seen(sessionId: number, actor: Actor): Promise<{ previous: Date | null } | null> {
    if (!(await agentSessionService.findById(sessionId))) return null;
    return { previous: await sessionReadService.mark(sessionId, actor) };
  },

  async park(sessionId: number, input: SessionPark, actor: Actor) {
    if (!(await agentSessionService.findById(sessionId))) return null;
    const item = await parkedItemService.create(
      {
        session_id: sessionId,
        note: input.note,
        trigger: input.trigger,
        status: 'waiting',
        dueAt: null,
      },
      actor,
    );
    await agentSessionService.announce(sessionId);
    return item;
  },

  async parkedDone(id: number, actor: Actor) {
    const item = await parkedItemService.update(id, { status: 'done' }, actor);
    if (item) await agentSessionService.announce(item.session_id);
    return item;
  },

  /** End a session: stop its process where there is one, and mark it ended. */
  async end(sessionId: number, actor: Actor) {
    const session = await agentSessionService.findById(sessionId);
    if (!session) return null;
    if (session.kind === 'claude_code' && session.state !== 'ended')
      await claudeCode.stop(session.externalId);
    return agentSessionService.update(
      sessionId,
      { state: 'ended', needs: 'nothing', needsNote: null },
      actor,
    );
  },

  /** Take an ended session off the board. Its record and history stay. */
  async archive(sessionId: number, actor: Actor) {
    const session = await agentSessionService.findById(sessionId);
    if (!session) return null;
    if (session.state !== 'ended') return { error: 'End the session before archiving it.' };
    return agentSessionService.update(sessionId, { archived: true }, actor);
  },
};
