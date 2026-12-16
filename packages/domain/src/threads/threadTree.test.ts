import { describe, expect, it } from 'vitest';
import { readCommand } from './commands.js';
import { subAgentsOf } from './threadTree.service.js';

const at = (minute: number) => new Date(Date.UTC(2026, 11, 15, 10, minute));
const event = (type: string, minute: number, payload: Record<string, unknown>) => ({
  type: `hook.${type}`,
  payload,
  createdAt: at(minute),
});

describe('sub-agents read off a session', () => {
  it('pairs each start with the launch before it and its own stop', () => {
    const agents = subAgentsOf([
      event('PreToolUse', 0, { tool_name: 'Bash', tool_input: { command: 'ls' } }),
      event('PreToolUse', 0, {
        tool_name: 'Agent',
        tool_input: { description: 'Find the schema' },
      }),
      event('PreToolUse', 0, { tool_name: 'Task', tool_input: { subagent_type: 'Explore' } }),
      event('SubagentStart', 1, { agent_id: 'a1', agent_type: 'general-purpose' }),
      event('SubagentStart', 1, { agent_id: 'a2', agent_type: 'Explore' }),
      event('SubagentStop', 4, { agent_id: 'a1' }),
    ]);
    expect(agents).toEqual([
      {
        id: 'a1',
        type: 'general-purpose',
        task: 'Find the schema',
        startedAt: at(1),
        endedAt: at(4),
      },
      { id: 'a2', type: 'Explore', task: 'Explore', startedAt: at(1), endedAt: null },
    ]);
  });
  it('keeps a sub-agent it only saw stop', () => {
    expect(subAgentsOf([event('SubagentStop', 3, { agent_id: 'q', agent_type: '' })])).toEqual([]);
    expect(subAgentsOf([event('SubagentStop', 2, { agent_id: 'z', agent_type: 'Plan' })])).toEqual([
      { id: 'z', type: 'Plan', task: null, startedAt: at(2), endedAt: at(2) },
    ]);
  });
});

describe('a tool call, whichever model made it', () => {
  it('reads one from Claude Code, which does not say how it ended', () => {
    expect(
      readCommand({
        id: 7,
        type: 'hook.PreToolUse',
        createdAt: at(1),
        payload: { tool_name: 'Bash', tool_input: { timeout: 5, command: 'wc -l\n  model.md' } },
      }),
    ).toEqual({
      key: 'e7',
      at: at(1),
      name: 'Bash',
      summary: 'wc -l model.md',
      failed: null,
      durationMs: null,
    });
  });
  it("reads one from Mycroft's own harness, which does", () => {
    expect(
      readCommand({
        id: 8,
        type: 'harness.tool',
        createdAt: at(2),
        payload: { name: 'read_file', arguments: '{"path":"a.md"}', durationMs: 12, failed: true },
      }),
    ).toEqual({
      key: 'e8',
      at: at(2),
      name: 'read_file',
      summary: '{"path":"a.md"}',
      failed: true,
      durationMs: 12,
    });
  });
  it('shortens the name of a tool that comes from a tool server', () => {
    const named = (tool_name: string) =>
      readCommand({ id: 1, type: 'hook.PreToolUse', createdAt: at(1), payload: { tool_name } })
        .name;
    expect(named('mcp__plugin_mycroft-bridge_mycroft__propose_split')).toBe(
      'mycroft:propose_split',
    );
    expect(named('mcp__claude_ai_Figma__whoami')).toBe('claude_ai_Figma:whoami');
    expect(named('Bash')).toBe('Bash');
  });
});
