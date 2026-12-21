// When Mycroft tells the operator, unasked, that there is room for more work.
// It does so in a notice in the needs-you list (their choice, 2026-12-22:
// what has no thread becomes a notification; it was a thread of its own from
// 2026-12-20). Pure: the facts are read elsewhere.
//
// The rule is deliberately quiet. It is said at most once in the operator's
// day (their own start of day, from their settings), and only when both are
// true: a new session would start now, and something is kept that could be
// fed in. With nothing kept there is nothing to prompt them with.

export const ROOM_TITLE = 'Room for more work';

export interface RoomFacts {
  /** How many more sessions may start now: a number, null when nothing limits it, 0 when one would be held. */
  places: number | null;
  /** What is kept, in words ("3 notes and 1 queued line"); null when nothing is. */
  kept: string | null;
  /** When it was last said; null when it never has been. */
  lastSaidAt: Date | null;
  /** When the operator's day began. */
  dayBegan: Date;
}

export function shouldSayRoom(facts: RoomFacts): boolean {
  if (facts.places === 0 || facts.kept === null) return false;
  return facts.lastSaidAt === null || facts.lastSaidAt.getTime() < facts.dayBegan.getTime();
}

/** What the notice says. */
export function roomWords(places: number | null, kept: string, lines: string[]): string {
  const room =
    places === null
      ? 'There is room for more work'
      : `There is room for ${places} more ${places === 1 ? 'session' : 'sessions'}`;
  return [
    `${room}, and ${kept} ${/^1 (note|queued line)$/.test(kept) ? 'is' : 'are'} kept with nothing yet done with ${/^1 (note|queued line)$/.test(kept) ? 'it' : 'them'}.`,
    '',
    ...lines.map((line) => `- ${line}`),
    '',
    'Open the kept list from the header to start one or set it aside. Dismissing this means it is not said again today.',
  ].join('\n');
}
