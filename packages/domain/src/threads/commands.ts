import type { TreeCommand } from '@app/shared/thread/threadConsole.js';

// One tool call, from whichever model or harness made it, in one shape.

type Payload = Record<string, unknown>;
const str = (value: unknown) => (typeof value === 'string' && value !== '' ? value : null);

const INPUT_KEYS = ['command', 'file_path', 'path', 'pattern', 'description', 'query', 'url'];

/** A tool's name as it is listed: one from a tool server reads `server:tool`, Mycroft's own `mycroft:tool`. */
export const toolName = (name: string) =>
  name
    .replace(/^mcp__plugin_mycroft-bridge_mycroft__/, 'mycroft:')
    .replace(/^mcp__(?:plugin_)?(.+?)__/, '$1:');

/** One tool call, from either source, as the tree lists it. */
export function readCommand(event: {
  id: number;
  type: string;
  payload: unknown;
  createdAt: Date;
}): TreeCommand {
  const payload = (event.payload ?? {}) as Payload;
  const base = { key: `e${event.id}`, at: event.createdAt };
  if (event.type === 'harness.tool')
    return {
      ...base,
      name: str(payload['name']) ?? 'tool',
      summary: str(payload['arguments']) ?? '',
      failed: typeof payload['failed'] === 'boolean' ? payload['failed'] : null,
      durationMs: typeof payload['durationMs'] === 'number' ? payload['durationMs'] : null,
    };
  const input = (payload['tool_input'] ?? {}) as Payload;
  const known = INPUT_KEYS.map((key) => str(input[key])).find((value) => value !== null);
  const first = Object.values(input)
    .map(str)
    .find((value) => value !== null);
  return {
    ...base,
    name: toolName(str(payload['tool_name']) ?? 'tool'),
    summary: (known ?? first ?? '').replace(/\s+/g, ' '),
    // Claude Code's hook is sent as the call starts, so how it ended is not known.
    failed: null,
    durationMs: null,
  };
}
