// What a helper said, read out of the record Claude Code keeps of it (one
// JSON object a line). Only the helper's own words are taken: its tool calls
// are already in its log from the hooks, and what it was sent is its task.
// Pure: the file is read elsewhere and handed in as text.

export interface HelperWord {
  /** Stable for a line of the record, so the console can keep its place. */
  key: string;
  at: Date;
  text: string;
}

export function helperWords(record: string): HelperWord[] {
  const words: HelperWord[] = [];
  for (const line of record.split('\n')) {
    if (line.trim() === '') continue;
    let entry: {
      type?: unknown;
      uuid?: unknown;
      timestamp?: unknown;
      message?: { content?: unknown };
    };
    try {
      entry = JSON.parse(line);
    } catch {
      // A line still being written, or one this does not know: left out.
      continue;
    }
    if (entry.type !== 'assistant' || !Array.isArray(entry.message?.content)) continue;
    const at = typeof entry.timestamp === 'string' ? new Date(entry.timestamp) : null;
    if (!at || Number.isNaN(at.getTime())) continue;
    const said = entry.message.content
      .flatMap((block: { type?: unknown; text?: unknown }) =>
        block?.type === 'text' && typeof block.text === 'string' ? [block.text.trim()] : [],
      )
      .filter((text: string) => text !== '')
      .join('\n\n');
    if (said === '') continue;
    const id = typeof entry.uuid === 'string' ? entry.uuid : String(words.length);
    words.push({ key: `w${id}`, at, text: said });
  }
  return words;
}
