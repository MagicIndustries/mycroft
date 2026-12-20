import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { transcriptFolder } from './transcriptUsage.js';

// How a Claude Code session's last turn stands, read from the record it keeps
// of itself. Mycroft is normally told a turn has ended by the session's Stop
// hook. A hook sent while the server is down is never heard, so for a session
// whose ending was missed this is the only place its closing words are.
//
// OBSERVED, not documented (Claude Code 2.1.353, 2026-12-20): each part of a
// model message is a line of its own, type `assistant`, carrying the message's
// id and `stop_reason`; a turn that ran to its end closes on a line whose
// stop_reason is `end_turn`. A turn still going, or one cut off, closes on a
// tool call, a tool's result or the prompt itself. Lines of other types
// (titles, modes, hook summaries) follow the last message and say nothing
// about the turn.

export interface TurnEnd {
  /** The turn ran to its end: the model had the last word and stopped by itself. */
  ended: boolean;
  /** Its closing words, when it ended and said any. */
  said: string | null;
}

interface Line {
  type?: string;
  isSidechain?: boolean;
  isMeta?: boolean;
  message?: { id?: string; model?: string; stop_reason?: string | null; content?: unknown };
}

const textOf = (content: unknown): string =>
  Array.isArray(content)
    ? content
        .map((part: { type?: string; text?: unknown }) =>
          part?.type === 'text' && typeof part.text === 'string' ? part.text : '',
        )
        .join('')
    : typeof content === 'string'
      ? content
      : '';

/** How the last turn in a transcript's lines stands. Pure. */
export function turnEnd(lines: readonly string[]): TurnEnd {
  const spoken: Line[] = [];
  for (const raw of lines) {
    if (!raw.includes('"type"')) continue;
    let line: Line;
    try {
      line = JSON.parse(raw);
    } catch {
      continue;
    }
    if (line.type !== 'assistant' && line.type !== 'user') continue;
    // A helper's lines and Claude Code's own notes are not the session's turn.
    if (line.isSidechain || line.isMeta) continue;
    spoken.push(line);
  }
  const last = spoken.at(-1);
  const message = last?.type === 'assistant' ? last.message : undefined;
  if (message?.stop_reason !== 'end_turn' || message.model === '<synthetic>')
    return { ended: false, said: null };
  // The message's words may be spread over the lines before it.
  const parts: string[] = [];
  for (let i = spoken.length - 1; i >= 0; i -= 1) {
    const line = spoken[i];
    if (line?.type !== 'assistant' || line.message?.id !== message.id) break;
    parts.unshift(textOf(line.message?.content));
  }
  const said = parts.join('').trim();
  return { ended: true, said: said.length > 0 ? said : null };
}

/** How a session's last turn stands; null when it keeps no record this machine can read. */
export async function readTurnEnd(cwd: string, externalId: string): Promise<TurnEnd | null> {
  const file = join(transcriptFolder(cwd), `${externalId}.jsonl`);
  if (!existsSync(file)) return null;
  try {
    return turnEnd((await readFile(file, 'utf8')).split('\n'));
  } catch {
    return null;
  }
}
