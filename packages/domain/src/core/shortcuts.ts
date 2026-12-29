import { asksForStatus, type StandingPiece, standingText } from '../threads/standing.js';
import type { CoreRecord } from './context.js';

// Lines Mycroft's core answers by itself, in code, with no model call: where
// things stand, and the operator's stop, hold and go. They are the lines that
// must be answered at once and the same way every time. Pure: the record and
// the facts are handed in.

export type ShortcutKind = 'status' | 'stop' | 'hold' | 'go';

// The whole line, and nothing else on it: "stop using a grid" is an
// instruction about the work and goes to the model. Words that may be the
// answer to something Mycroft asked ("go ahead", "continue", "cancel", "wait")
// are left to the model too.
const END = '[\\s.!]*$';
const STOP = new RegExp(
  `^\\s*(please\\s+)?(stop|halt)(\\s+(it|that|this|everything|all( of it| work)?|the work|work|now))?(\\s+please)?${END}`,
  'i',
);
const HOLD = new RegExp(
  `^\\s*(please\\s+)?(hold|hold on|hold off|hold it|hold that|hold everything|pause|pause (it|that|everything))(\\s+please)?${END}`,
  'i',
);
const GO = new RegExp(
  `^\\s*(please\\s+)?(go|carry on|resume|start again|unpause)(\\s+please)?${END}`,
  'i',
);

/** Which shortcut a line is, if any. A status question that also asks for more is not one. */
export function readShortcut(line: string): ShortcutKind | null {
  if (STOP.test(line)) return 'stop';
  if (HOLD.test(line)) return 'hold';
  if (GO.test(line)) return 'go';
  return asksForStatus(line) === 'only' ? 'status' : null;
}

/** What the core took a shortcut line to mean, as it is recorded with the turn. */
export const SHORTCUT_UNDERSTOOD: Record<ShortcutKind, string> = {
  status: 'You asked where this thread stands.',
  stop: 'You want everything in this thread stopped.',
  hold: 'You want this thread held where it is.',
  go: 'You want this thread to carry on.',
};

// How a work item's state reads in the account of where things stand
// (standing.ts names its states after plan steps and thread cards).
const STANDING_STATE: Record<string, string> = {
  working: 'running',
  problem: 'failed',
  needs_operator: 'needs_you',
};

/** Where the thread stands, from its record alone: the brief, then its work and questions. */
export function statusText(record: CoreRecord): string {
  const working = record.items.filter((i) => i.state === 'working').length;
  const pieces: StandingPiece[] = record.items.map((i) => ({
    title: i.title,
    state: STANDING_STATE[i.state] ?? i.state,
    result: null,
    reason: null,
  }));
  const standing = standingText({
    title: record.title,
    now:
      working > 0
        ? `${working} piece${working === 1 ? '' : 's'} of work under way.`
        : record.items.length > 0
          ? 'no work is under way right now.'
          : 'no work has been started.',
    pieces,
    questions: record.questions.map((question) => ({ where: null, question })),
    delivered: [],
    latest: null,
  });
  const brief = record.brief
    ? [
        `What it is: ${record.brief.summary || 'not said yet.'}`,
        `What you want: ${record.brief.wants || 'not said yet.'}`,
        ...(record.amendments.length > 0
          ? ['Changed since it was first said:', ...record.amendments.map((a) => `- ${a}`)]
          : []),
      ]
    : ['Nothing is on record yet about what this thread is for.'];
  return [standing, '', ...brief].join('\n');
}

export interface HaltFacts {
  title: string;
  /** How many things are running in the thread: sessions and work items under way. */
  running: number;
  /** Whether the thread stands stopped by the operator. */
  stopped: boolean;
  /** What stopping did, in words, when something was running and was stopped. */
  did: string | null;
}

/** What is said to a stop, hold or go. */
export function haltText(kind: Exclude<ShortcutKind, 'status'>, f: HaltFacts): string {
  if (kind === 'go')
    return f.stopped
      ? `"${f.title}" is no longer stopped. I cannot start work myself yet, so nothing starts from this; what you want stays on record.`
      : `Nothing in "${f.title}" is stopped or held, so there is nothing to set going. I cannot start work myself yet; what you want stays on record.`;
  if (f.did) return f.did;
  return `Nothing is running in "${f.title}", so there is nothing to ${kind}.`;
}
