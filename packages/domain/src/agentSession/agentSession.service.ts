import type { Actor } from '@hodor/core';
import { events } from '#events';
import type {
  AgentSessionCreate,
  AgentSessionUpdate,
} from '@app/shared/agentSession/agentSession.schemas.js';
import { agentSessionRepository as repo } from './agentSession.repository.js';
import { agentSessionServiceBase as base } from './agentSession.service.base.js';
import { followReplacement } from './followReplacement.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

// Told whenever a session stops working, and which thread it was working for:
// there is then room for other work, and the thread's work has stopped.
const stoppedHandlers: ((threadId: number | null) => void)[] = [];
// Told whenever a session ends. A session that stops working is not yet
// ended, and still counts against a thread's sessions until it is.
const endedHandlers: ((threadId: number | null) => void)[] = [];
// Told whenever a session starts working: what must be in place while work
// goes on (the machine held awake) is put there at once, not on a timer.
const startedHandlers: ((threadId: number | null) => void)[] = [];

export const agentSessionService = {
  ...base,
  // -- custom domain methods below --

  /** Tell open control surfaces that something about this session changed. */
  announce: (id: number) => events.emit('agentSession.changed', { id }),

  // Every change to a session is announced, so a screen on another device is
  // never looking at stale state.
  async create(data: AgentSessionCreate, actor: Actor) {
    const row = await base.create(data, actor);
    await events.emit('agentSession.changed', { id: row.id });
    if (row.state === 'working') for (const told of startedHandlers) told(row.thread_id);
    return row;
  },
  // A change of state or of need is stamped with when it happened, so a card
  // can say how long a session has been that way.
  async update(id: number, patch: AgentSessionUpdate, actor: Actor) {
    const stamped = { ...patch };
    let stopped = false;
    let started = false;
    let ended = false;
    if (patch.state !== undefined || patch.needs !== undefined) {
      const current = await repo.findById(id);
      stopped =
        current?.state === 'working' && patch.state !== undefined && patch.state !== 'working';
      started = patch.state === 'working' && current?.state !== 'working';
      ended = !!current && current.state !== 'ended' && patch.state === 'ended';
      if (patch.state !== undefined && current?.state !== patch.state)
        stamped.stateSince = new Date();
      if (patch.needs !== undefined && current?.needs !== patch.needs)
        stamped.needsSince = patch.needs === 'nothing' ? null : new Date();
    }
    const row = await base.update(id, stamped, actor);
    await events.emit('agentSession.changed', { id });
    if (started) for (const told of startedHandlers) told(row?.thread_id ?? null);
    if (stopped) for (const told of stoppedHandlers) told(row?.thread_id ?? null);
    if (ended) for (const told of endedHandlers) told(row?.thread_id ?? null);
    return row;
  },

  /** Be told each time a session stops working. */
  onStoppedWorking(told: (threadId: number | null) => void): void {
    stoppedHandlers.push(told);
  },

  /** Be told each time a session starts working. */
  onStartedWorking(told: (threadId: number | null) => void): void {
    startedHandlers.push(told);
  },

  /** Be told each time a session ends. */
  onEnded(told: (threadId: number | null) => void): void {
    endedHandlers.push(told);
  },

  findLive: () => repo.findLive(),
  findCountable: () => repo.findCountable(),
  findBoard: () => repo.findBoard(),
  findForThreads: (ids: number[]) => repo.findForThreads(ids),

  /** A session's first appearance: what the caller knows, and the defaults for the rest. */
  async register(
    data: Pick<
      AgentSessionCreate,
      'externalId' | 'title' | 'cwd' | 'kind' | 'launch' | 'state' | 'project_id' | 'task' | 'model'
    > & {
      permissionMode?: string | null;
      thread_id?: number | null;
      purpose?: AgentSessionCreate['purpose'];
      startedBy?: AgentSessionCreate['startedBy'];
      parent_session_id?: number | null;
      replaces_session_id?: number | null;
      account_id?: number | null;
    },
    actor: Actor,
  ) {
    return this.create(
      {
        permissionMode: null,
        thread_id: null,
        purpose: null,
        startedBy: null,
        parent_session_id: null,
        replaces_session_id: null,
        account_id: null,
        ...data,
        machine_id: null,
        modelSeen: null,
        asleep: false,
        tokensInput: 0,
        tokensCacheWrite: 0,
        tokensCacheRead: 0,
        tokensOutput: 0,
        modelCalls: 0,
        contextTokens: 0,
        effort: null,
        lastMessage: null,
        awaitingReply: false,
        lastSeenAt: new Date(),
        note: null,
        handover: null,
        needs: 'nothing',
        needsNote: null,
        needsSince: null,
        stateSince: new Date(),
        position: await repo.nextPosition(),
        archived: false,
      },
      actor,
    );
  },

  /**
   * Resolve what a sender typed — an external id, an id prefix, or a title — to a live session.
   * A name that belonged to a session since replaced by a fresh one reaches the replacement.
   */
  async resolveLive(ref: string) {
    const live = await repo.findLive();
    const found =
      live.find((s) => s.externalId === ref) ??
      live.find((s) => s.title === ref) ??
      live.find((s) => ref.length >= 8 && s.externalId.startsWith(ref));
    if (found) return found;
    const ended = await repo.findEndedByRef(ref);
    return ended ? followReplacement(ended, (id) => repo.findReplacing(id)) : undefined;
  },

  /**
   * The session a message for this one should reach: itself, or the fresh
   * session that replaced it when it grew too long (thread 226: an answer to
   * a question the old session asked was kept "for nobody" while its
   * replacement was at work). An ended session nothing replaced is returned
   * as it is, so callers still see that it ended.
   */
  async current(id: number) {
    const row = await repo.findById(id);
    if (row?.state !== 'ended' || row.asleep) return row;
    return (await followReplacement(row, (at) => repo.findReplacing(at))) ?? row;
  },
};
