import type { Actor } from '@hodor/core';
import type { ThreadTree, TreeLink, TreeNode } from '@app/shared/thread/threadConsole.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { busMessageService } from '../busMessage/busMessage.service.js';
import { sessionEventService } from '../sessionEvent/sessionEvent.service.js';
import { threadService } from '../thread/thread.service.js';
import { cards } from './threads.service.js';

// Everything that is working, as things and the lines between them: each
// thread, the threads that split out of it, the sessions working for it, the
// sub-agents those sessions started, and which sessions have messaged which.
// The answer is a flat graph on purpose. The history screen folds it into an
// indented tree; a drawn or 3D view can lay the same nodes and links out in
// space and watch them change, with nothing here needing to know.

// The framework's list ceiling, as in the console's overview.
const RECENT = 200;

type Payload = Record<string, unknown>;
const str = (value: unknown) => (typeof value === 'string' && value !== '' ? value : null);

export interface SubAgent {
  id: string;
  type: string;
  /** What it was asked to do, when the launch that started it was seen. */
  task: string | null;
  startedAt: Date;
  endedAt: Date | null;
}

/**
 * The sub-agents of one session, read off its hook events in the order they
 * arrived. Claude Code says a sub-agent started and stopped, by id; what it
 * was asked to do is only in the tool call that launched it, which carries no
 * id, so each start is given the oldest launch not yet matched to one.
 */
export function subAgentsOf(
  events: { type: string; payload: unknown; createdAt: Date }[],
): SubAgent[] {
  const agents = new Map<string, SubAgent>();
  const launches: string[] = [];
  for (const event of events) {
    const payload = (event.payload ?? {}) as Payload;
    if (event.type === 'hook.PreToolUse') {
      const input = (payload['tool_input'] ?? {}) as Payload;
      launches.push(str(input['description']) ?? str(input['subagent_type']) ?? '');
      continue;
    }
    const id = str(payload['agent_id']);
    if (!id) continue;
    if (event.type === 'hook.SubagentStart')
      agents.set(id, {
        id,
        type: str(payload['agent_type']) ?? 'agent',
        task: launches.shift() || null,
        startedAt: event.createdAt,
        endedAt: null,
      });
    else if (event.type === 'hook.SubagentStop') {
      const known = agents.get(id);
      if (known) known.endedAt = event.createdAt;
      // A stop with no start seen: it ran, and that is all that is known. One
      // that names no kind of agent is Claude Code's own housekeeping, not
      // something the session started (seen 2026-12-15, Claude Code 2.1.346).
      else if (str(payload['agent_type']))
        agents.set(id, {
          id,
          type: str(payload['agent_type']) ?? 'agent',
          task: null,
          startedAt: event.createdAt,
          endedAt: event.createdAt,
        });
    }
  }
  return [...agents.values()];
}

export const threadTreeService = {
  async tree(actor: Actor): Promise<ThreadTree> {
    const rows = await threadService.findRecent(RECENT);
    const threads = await cards(rows, actor);
    const ids = new Set(rows.map((r) => r.id));
    const sessions = await agentSessionService.findForThreads([...ids]);
    const sessionIds = sessions.map((s) => s.id);
    const [events, messages] = await Promise.all([
      sessionEventService.findOfTypesForSessions(sessionIds, [
        'hook.PreToolUse',
        'hook.SubagentStart',
        'hook.SubagentStop',
      ]),
      busMessageService.findSentBy(sessionIds),
    ]);

    const nodes: TreeNode[] = [];
    const links: TreeLink[] = [];
    const link = (from: string, to: string, kind: TreeLink['kind'], extra?: Partial<TreeLink>) =>
      links.push({ from, to, kind, relation: null, count: 1, ...extra });

    for (const thread of threads) {
      nodes.push({
        id: `t${thread.id}`,
        kind: 'thread',
        label: thread.title,
        state: thread.state,
        detail: thread.blocked ?? thread.needs[0]?.reason ?? thread.project,
        startedAt: thread.createdAt,
        endedAt: thread.closedAt,
      });
      // A parent older than the list reaches back is not drawn; its child then stands alone.
      if (thread.parent_id !== null && ids.has(thread.parent_id))
        link(`t${thread.parent_id}`, `t${thread.id}`, 'split', { relation: thread.relation });
    }
    for (const session of sessions) {
      if (session.thread_id === null) continue;
      const ended = session.state === 'ended';
      nodes.push({
        id: `s${session.id}`,
        kind: 'session',
        label: session.title,
        state: session.state,
        detail: session.note ?? session.task,
        startedAt: session.createdAt,
        endedAt: ended ? session.stateSince : null,
      });
      link(`t${session.thread_id}`, `s${session.id}`, 'works_for');
      for (const agent of subAgentsOf(events.filter((e) => e.session_id === session.id))) {
        nodes.push({
          id: `a${session.id}-${agent.id}`,
          kind: 'agent',
          label: agent.task ?? agent.type,
          // A sub-agent cannot outlive the session that started it.
          state: agent.endedAt || ended ? 'finished' : 'running',
          detail: agent.task ? agent.type : null,
          startedAt: agent.startedAt,
          endedAt: agent.endedAt ?? (ended ? session.stateSince : null),
        });
        link(`s${session.id}`, `a${session.id}-${agent.id}`, 'spawned');
      }
    }
    const known = new Set(sessionIds);
    const sent = new Map<string, number>();
    for (const message of messages) {
      if (message.fromSession_id === null || message.toSession_id === null) continue;
      if (!known.has(message.toSession_id)) continue;
      const key = `s${message.fromSession_id}>s${message.toSession_id}`;
      sent.set(key, (sent.get(key) ?? 0) + 1);
    }
    for (const [key, count] of sent) {
      const [from, to] = key.split('>');
      if (from && to) link(from, to, 'messaged', { count });
    }
    return { nodes, links };
  },
};
