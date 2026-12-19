import { helperPurpose } from '@app/shared/agentSession/purpose.js';
import type { Actor } from '@hodor/core';
import type {
  ThreadTree,
  TreeCommand,
  TreeCommands,
  TreeLink,
  TreeNode,
} from '@app/shared/thread/threadConsole.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { busMessageService } from '../busMessage/busMessage.service.js';
import { orchestratorActionService } from '../orchestratorAction/orchestratorAction.service.js';
import { sessionEventService } from '../sessionEvent/sessionEvent.service.js';
import { threadService } from '../thread/thread.service.js';
import { readCommand } from './commands.js';
import { cards } from './threads.service.js';

// Everything that is working, as things and the lines between them: each
// thread, the threads that split out of it, the sessions working for it, the
// sub-agents those sessions started, and which sessions have messaged which.
// The answer is a flat graph on purpose. The history screen folds it into an
// indented tree; a drawn or 3D view can lay the same nodes and links out in
// space and watch them change, with nothing here needing to know.

// Sub-agents and tool calls are read from whatever a session's model or
// harness reports, into the same shapes: Claude Code through its hooks,
// Mycroft's own harness for other models through the events it logs. A source
// that reports neither simply has nothing under its session, and that is as
// far down as it can be followed. A new source needs only to record the same
// events, or be read here into the same shapes.

// A display choice, not a measured figure: how many of the latest tool calls
// are listed under one session or sub-agent.
const COMMANDS_SHOWN = 100;
// Display choices too: how many of the latest tool calls of each session and
// sub-agent, and of the latest things Mycroft did in each of its threads, are
// put in the graph itself. The rest are behind the count.
const COMMANDS_IN_GRAPH = 5;
const ACTIONS_IN_GRAPH = 30;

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
      const tool = str(payload['tool_name']);
      if (tool !== 'Agent' && tool !== 'Task') continue;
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
    const ownIds = rows.filter((r) => r.owner === 'mycroft').map((r) => r.id);
    const [events, messages, counts, acted, recent, actions] = await Promise.all([
      sessionEventService.findSubAgentEvents(sessionIds),
      busMessageService.findSentBy(sessionIds),
      sessionEventService.countCommands(sessionIds),
      orchestratorActionService.countByThread(ownIds),
      sessionEventService.findRecentCommands(sessionIds, COMMANDS_IN_GRAPH),
      Promise.all(
        ownIds.map((id) => orchestratorActionService.findLatestForOwnThread(id, ACTIONS_IN_GRAPH)),
      ),
    ]);
    const commands = (sessionId: number, agent: string) =>
      Number(counts.find((c) => c.session_id === sessionId && c.agent === agent)?.calls ?? 0);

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
        purpose: thread.purpose,
        detail: thread.blocked ?? thread.needs[0]?.reason ?? thread.project,
        owner: thread.owner,
        meta:
          [thread.project, thread.model ? `model ${thread.model}` : null]
            .filter(Boolean)
            .join(' · ') || null,
        startedAt: thread.createdAt,
        endedAt: thread.closedAt,
        // For one of Mycroft's own threads: everything it did as part of it.
        commands: acted
          .filter((a) => a.ownThread_id === thread.id)
          .reduce((sum, a) => sum + Number(a.actions), 0),
      });
      // A parent older than the list reaches back is not drawn; its child then stands alone.
      if (thread.parent_id !== null && ids.has(thread.parent_id))
        link(`t${thread.parent_id}`, `t${thread.id}`, 'split', { relation: thread.relation });
    }
    // Each thing Mycroft did, under the thread of its own it was part of.
    for (const action of actions.flat()) {
      const at = action.createdAt;
      nodes.push({
        id: `o${action.id}`,
        kind: 'action',
        owner: 'mycroft',
        label: action.summary,
        state: action.failed ? 'failed' : 'done',
        detail: action.kind,
        purpose: null,
        meta: null,
        startedAt: at,
        endedAt: new Date(at.getTime() + (action.durationMs ?? 0)),
        commands: 0,
      });
      link(`t${action.ownThread_id}`, `o${action.id}`, 'did');
      if (action.thread_id !== null && ids.has(action.thread_id))
        link(`o${action.id}`, `t${action.thread_id}`, 'acted_on');
    }
    // What Mycroft did for each of the operator's threads, as a line between the two.
    for (const a of acted)
      if (a.thread_id !== null && ids.has(a.thread_id))
        link(`t${a.ownThread_id}`, `t${a.thread_id}`, 'acted_on', { count: Number(a.actions) });
    for (const session of sessions) {
      if (session.thread_id === null) continue;
      const ended = session.state === 'ended';
      nodes.push({
        id: `s${session.id}`,
        kind: 'session',
        owner: 'operator',
        meta:
          threads
            .find((t) => t.id === session.thread_id)
            ?.workers.filter((w) => w.session_id === session.id)
            .map((w) => [w.model, w.effort, w.node].filter(Boolean).join(' · '))[0] || null,
        label: session.title,
        // Asleep: stopped by Mycroft with nothing waiting on it, and woken by the next thing sent.
        state: ended && session.asleep ? 'asleep' : session.state,
        detail: session.note ?? session.task,
        purpose: session.purpose,
        startedAt: session.createdAt,
        endedAt: ended ? session.stateSince : null,
        commands: commands(session.id, ''),
      });
      link(`t${session.thread_id}`, `s${session.id}`, 'works_for');
      for (const agent of subAgentsOf(events.filter((e) => e.session_id === session.id))) {
        nodes.push({
          id: `a${session.id}-${agent.id}`,
          kind: 'agent',
          owner: 'operator',
          meta: null,
          label: agent.task ?? agent.type,
          // A sub-agent cannot outlive the session that started it.
          state: agent.endedAt || ended ? 'finished' : 'running',
          detail: agent.task ? agent.type : null,
          // A helper is not told its purpose; some kinds of helper say it by name.
          purpose: helperPurpose(agent.type),
          startedAt: agent.startedAt,
          endedAt: agent.endedAt ?? (ended ? session.stateSince : null),
          commands: commands(session.id, agent.id),
        });
        link(`s${session.id}`, `a${session.id}-${agent.id}`, 'spawned');
      }
    }
    // The latest tool calls, under the session or sub-agent that made them.
    const drawn = new Set(nodes.map((n) => n.id));
    for (const event of recent) {
      if (event.session_id === null || !drawn.has(`s${event.session_id}`)) continue;
      const command = readCommand(event);
      const by = `a${event.session_id}-${event.agent}`;
      nodes.push({
        id: `c${event.id}`,
        kind: 'command',
        owner: 'operator',
        label: `${command.name} ${command.summary}`.trim(),
        state: command.failed ? 'failed' : 'done',
        detail: null,
        purpose: null,
        meta: null,
        startedAt: command.at,
        endedAt: command.at,
        commands: 0,
      });
      link(
        event.agent !== '' && drawn.has(by) ? by : `s${event.session_id}`,
        `c${event.id}`,
        'ran',
      );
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

  /** The latest tool calls of one session (`s82`) or sub-agent (`a82-<id>`) of the tree, newest first. */
  async commands(node: string): Promise<TreeCommands> {
    const match = /^[tsa](\d+)(?:-(.+))?$/.exec(node);
    if (!match) return { items: [] };
    // One of Mycroft's own threads: what it did, in the same shape as a tool call.
    if (node.startsWith('t')) {
      const actions = await orchestratorActionService.findLatestForOwnThread(
        Number(match[1]),
        COMMANDS_SHOWN,
      );
      return {
        items: actions.map((a) => ({
          key: `o${a.id}`,
          at: a.createdAt,
          name: a.kind,
          summary: a.summary,
          failed: a.failed,
          durationMs: a.durationMs,
        })),
      };
    }
    const rows = await sessionEventService.findCommands(
      Number(match[1]),
      node.startsWith('a') ? (match[2] ?? '') : '',
      COMMANDS_SHOWN,
    );
    return { items: rows.map(readCommand) };
  },
};
