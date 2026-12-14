// What a line typed at the console's prompt means. One parser, shared by every
// place a line can come from (the console today, a terminal command later), so
// a prefix means the same thing everywhere.
//
//   plain text        a prompt: for the thread in focus, or a new thread
//   /now text         the same, said out loud
//   /new text         a new thread, even with one in focus
//   /note text        filed, nothing is started
//   /later text       queued on the thread, sent on with /go
//   /go               send the thread's oldest queued line now
//   /title text       rename the thread
//   /project name     say which project the thread works in
//   /done  /reopen    close the thread, or open it again
//   @name ...         address a thread by a word of its title, or its number;
//                     alone, it puts that thread in focus
//
// A slash word that is not in this list is left alone, so a prompt can still
// begin with a command meant for the session itself.

export type ParsedLine =
  | { do: 'prompt' | 'note' | 'later'; text: string; to: string | null; fresh: boolean }
  | { do: 'title' | 'project'; text: string; to: string | null }
  | { do: 'done' | 'reopen' | 'go' | 'focus'; to: string | null }
  | { do: 'error'; message: string };

const WITH_TEXT = new Set(['now', 'new', 'note', 'later', 'title', 'project']);
const ALONE = new Set(['done', 'reopen', 'go']);

export function parseLine(raw: string): ParsedLine {
  let rest = raw.trim();
  let to: string | null = null;
  const address = /^@(\S+)\s*/.exec(rest);
  if (address?.[1]) {
    to = address[1];
    rest = rest.slice(address[0].length);
    if (rest === '') return { do: 'focus', to };
  }
  const command = /^\/([a-z]+)(?:\s+|$)/.exec(rest);
  const word = command?.[1];
  if (word && ALONE.has(word)) return { do: word as 'done' | 'reopen' | 'go', to };
  if (word && WITH_TEXT.has(word)) {
    const text = rest.slice(command[0].length).trim();
    if (text === '') return { do: 'error', message: `/${word} needs some text after it.` };
    if (word === 'title' || word === 'project') return { do: word, text, to };
    if (word === 'note' || word === 'later') return { do: word, text, to, fresh: false };
    return { do: 'prompt', text, to, fresh: word === 'new' };
  }
  if (rest === '') return { do: 'error', message: 'Nothing to send.' };
  return { do: 'prompt', text: rest, to, fresh: false };
}

/** A stored entry, put back the way it was typed, for the prompt's history. */
export function asTyped(kind: 'prompt' | 'note' | 'later', body: string): string {
  return kind === 'prompt' ? body : `/${kind} ${body}`;
}
