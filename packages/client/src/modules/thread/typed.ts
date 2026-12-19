// What the operator has typed at each prompt, for the up and down arrows. The
// history of a prompt is only what they entered there: prompts and commands
// alike, and nothing that Mycroft, a session or a test put into the thread
// (asked for 2026-12-19). A command is never sent to the server as a line, so
// the record is kept in the browser, one list for the general line and one for
// each thread. Where there is no list yet (another browser, or lines typed
// before this was kept), the server's record of the operator's own lines is
// used instead.

// PLACEHOLDER, not measured: how many lines are kept for each prompt.
const KEPT = 200;

const key = (target: number | null) => `mycroft.console.typed.${target ?? 'general'}`;

export function readTyped(target: number | null): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(key(target)) ?? '[]') as unknown;
    return Array.isArray(list) ? list.filter((l): l is string => typeof l === 'string') : [];
  } catch {
    return [];
  }
}

/** The list with a line added: not twice running, and no longer than is kept. */
export function withTyped(list: readonly string[], line: string): string[] {
  const text = line.trim();
  if (text === '' || list[list.length - 1] === text) return [...list];
  return [...list, text].slice(-KEPT);
}

export function noteTyped(target: number | null, line: string): string[] {
  const next = withTyped(readTyped(target), line);
  try {
    localStorage.setItem(key(target), JSON.stringify(next));
  } catch {
    // The line is then recalled only until the page is reloaded.
  }
  return next;
}
