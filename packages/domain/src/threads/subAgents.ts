// The helpers a session started inside itself, read off its hook events. On
// its own so both the tree and the code that makes a thread of each helper can
// use it.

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
