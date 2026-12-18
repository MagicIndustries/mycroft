import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { addTokens, NO_TOKENS, type TokenUse } from '@app/shared/agentSession/tokenUse.js';

// Reading what a Claude Code session has used from the record it keeps of
// itself: one JSON line per event under ~/.claude/projects/<folder>/, with the
// provider's token counts on each of the model's messages. A message is
// written once per part of its content, each time with the same counts, so
// each is counted once by its id. Sub-agents the session started keep records
// of their own beside it, and are counted with it.

const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

/** The tokens in a transcript's lines, each model message counted once. */
export function sumUsage(lines: Iterable<string>, seen = new Set<string>()): TokenUse {
  let use = NO_TOKENS;
  for (const line of lines) {
    if (!line.includes('"usage"')) continue;
    let event: {
      type?: string;
      requestId?: string;
      message?: { id?: string; model?: string; usage?: Record<string, unknown> };
    };
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    const usage = event.message?.usage;
    // Claude Code writes lines of its own under a made-up model; they used nothing.
    if (event.type !== 'assistant' || !usage || event.message?.model === '<synthetic>') continue;
    const key = `${event.message?.id}:${event.requestId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    use = addTokens(use, {
      input: num(usage['input_tokens']),
      cacheWrite: num(usage['cache_creation_input_tokens']),
      cacheRead: num(usage['cache_read_input_tokens']),
      output: num(usage['output_tokens']),
      calls: 1,
    });
  }
  return use;
}

/** The folder Claude Code keeps a working folder's sessions in. */
export const transcriptFolder = (cwd: string) =>
  join(homedir(), '.claude', 'projects', cwd.replace(/[^a-zA-Z0-9]/g, '-'));

/** What a session has used so far; null when it keeps no record this machine can read. */
export async function readUsage(cwd: string, externalId: string): Promise<TokenUse | null> {
  const folder = transcriptFolder(cwd);
  const main = join(folder, `${externalId}.jsonl`);
  if (!existsSync(main)) return null;
  const files = [main];
  const helpers = join(folder, externalId, 'subagents');
  if (existsSync(helpers))
    for (const name of await readdir(helpers))
      if (name.endsWith('.jsonl')) files.push(join(helpers, name));
  const seen = new Set<string>();
  let use = NO_TOKENS;
  for (const file of files)
    use = addTokens(use, sumUsage((await readFile(file, 'utf8')).split('\n'), seen));
  return use;
}
