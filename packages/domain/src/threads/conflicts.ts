// The record of a merge conflict: how one ends, and how it is put in words.
// Pure: what git and the records say is read elsewhere and handed in, so the
// rules can be tested without a repo or a database.

/** The files of a conflict as stored: one to a line. */
export const readFiles = (text: string | null): string[] =>
  (text ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

/** Every file a conflict has been seen in, the earlier ones first. */
export function allFiles(known: string[], now: string[]): string[] {
  return [...known, ...now.filter((file) => !known.includes(file))];
}

export interface EndingFacts {
  /** The branch's work is on the repo's default branch. */
  landed: boolean;
  /** The thread was closed with its branch not landed. */
  closed: boolean;
  /** One side's branch now contains the other side as it stood when the conflict was first seen. */
  merged: boolean;
}

export interface Ending {
  state: 'resolved' | 'gone';
  note: string;
}

/**
 * How a conflict that git no longer reports has ended. It was resolved when
 * one side took the other in, or when the branch landed: either way somebody
 * chose what to keep. Otherwise nothing was chosen and it has only gone away.
 */
export function ending(facts: EndingFacts): Ending {
  if (facts.landed)
    return {
      state: 'resolved',
      note: 'The branch landed, so the conflict was settled on the way in.',
    };
  if (facts.merged)
    return { state: 'resolved', note: 'The other side was merged in and the conflict settled.' };
  if (facts.closed) return { state: 'gone', note: 'The thread was closed with the conflict open.' };
  return {
    state: 'gone',
    note: 'The branches no longer conflict, and neither took the other in: a change was withdrawn or moved.',
  };
}

export type Kept = 'both' | 'ours' | 'theirs' | 'mixed';

/** A resolution gave something up when it did not keep both sides whole. */
export const gaveUp = (kept: Kept): boolean => kept !== 'both';

/**
 * Whether a resolution broke the rule that a session does not choose a loser:
 * something was given up, and neither Mycroft nor the operator had ruled.
 */
export function unruled(kept: Kept | null, ruledBy: string | null): boolean {
  return kept !== null && gaveUp(kept) && ruledBy === null;
}

const KEPT: Record<Kept, string> = {
  both: "kept both sides' changes",
  ours: "kept this thread's side and dropped the other",
  theirs: "kept the other side and dropped this thread's",
  mixed: 'kept part of each side and dropped the rest',
};
export const keptWords = (kept: Kept): string => KEPT[kept];

/** What a session is told to do about a conflict, after the news of it. */
export const POLICY =
  "Where both sides' changes can be kept, keep both and resolve it yourself. Where one side's change has to give way, do not choose: ask with conflict_ask and wait for the ruling. When it is resolved, say what you kept from each side and why with conflict_resolved.";

export interface ConflictFacts {
  id: number;
  repo: string;
  against: 'main' | 'thread';
  /** The default branch's name, or the other thread's title. */
  other: string;
  files: string[];
}

/** One conflict in a line, as a session or the operator reads it. */
export function conflictLine(facts: ConflictFacts): string {
  const against = facts.against === 'main' ? facts.other : `the thread "${facts.other}"`;
  return `conflict #${facts.id} in ${facts.repo} with ${against}: ${facts.files.join(', ')}`;
}
