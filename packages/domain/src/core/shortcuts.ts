import { asksForStatus, type StandingPiece, standingText } from '../threads/standing.js';
import type { CoreRecord } from './context.js';

// Lines Mycroft's core answers by itself, in code, with no model call: where
// things stand, the operator's stop, hold and go, and undo. They are the lines
// that must be answered at once and the same way every time. Pure: the record
// and the facts are handed in.

export type ShortcutKind = 'status' | 'stop' | 'hold' | 'go' | 'undo' | 'merge';

// The whole line, and nothing else on it: "stop using a grid" is an
// instruction about the work and goes to the model, and so does "wait, what
// about the title?". Words that may be the answer to something Mycroft asked
// ("go ahead", "continue", "cancel") are left to the model too. "wait" and
// "hold on" alone are a hold: in any other thread they are a /stop
// (shared/thread/line.ts), and a thread the core speaks for answers them here.
const END = '[\\s.!]*$';
const STOP = new RegExp(
  `^\\s*(please\\s+)?(/stop|stop|halt)(\\s+(it|that|this|everything|all( of it| work)?|the work|work|now))?(\\s+please)?${END}`,
  'i',
);
const HOLD = new RegExp(
  `^\\s*(please\\s+)?(wait|hold|hold on|hold off|hold it|hold that|hold everything|pause|pause (it|that|everything))(\\s+please)?${END}`,
  'i',
);
const GO = new RegExp(
  `^\\s*(please\\s+)?(go|carry on|resume|start again|unpause)(\\s+please)?${END}`,
  'i',
);

const UNDO = new RegExp(`^\\s*(please\\s+)?undo(\\s+(that|it|this))?(\\s+please)?${END}`, 'i');

// "merge it", "merge 649", "please merge the pull request now": the whole
// line, and nothing else on it. "merge it and deploy to test" asks for more
// and goes to the model.
const MERGE = new RegExp(
  `^\\s*(please\\s+)?merge(\\s+(it|that|this|them|everything|the\\s+(pr|pull request|work|branch)|(pr|pull request)?\\s*#?(\\d+)))?(\\s+(now|in|please))*${END}`,
  'i',
);

/** The pull request a bare "merge" line names by number; null when it names none. */
export function mergeNumber(line: string): number | null {
  const n = MERGE.exec(line)?.[6];
  return n === undefined ? null : Number(n);
}

/** Which shortcut a line is, if any. A status question that also asks for more is not one. */
export function readShortcut(line: string): ShortcutKind | null {
  if (STOP.test(line)) return 'stop';
  if (UNDO.test(line)) return 'undo';
  if (HOLD.test(line)) return 'hold';
  if (GO.test(line)) return 'go';
  if (MERGE.test(line)) return 'merge';
  return asksForStatus(line) === 'only' ? 'status' : null;
}

// A number alone, when a question with numbered choices is open: "2", "2.",
// "option 2", "#2". Only these bare forms are taken here, with no model call;
// anything with more words on it goes to the model to be read.
const CHOICE = /^\s*(?:(?:option|choice|number|no\.?)\s*)?#?(\d)\s*[.)!]*\s*$/i;

/**
 * Which of an open question's choices a line picks by number alone; null when
 * the line is anything more than a number, or there is no such choice.
 */
export function readChoice(line: string, choices: number): number | null {
  const n = Number(CHOICE.exec(line)?.[1] ?? Number.NaN);
  return Number.isInteger(n) && n >= 1 && n <= choices ? n : null;
}

/** What the core took a shortcut line to mean, as it is recorded with the turn. */
export const SHORTCUT_UNDERSTOOD: Record<ShortcutKind, string> = {
  status: 'You asked where this thread stands.',
  stop: 'You want everything in this thread stopped.',
  hold: 'You want this thread held where it is.',
  go: 'You want this thread to carry on.',
  undo: 'You want the last restart undone.',
  merge: "You want this thread's finished work merged.",
};

// How a work item's state reads in the account of where things stand
// (standing.ts names its states after plan steps and thread cards).
const STANDING_STATE: Record<string, string> = {
  working: 'running',
  problem: 'failed',
  needs_operator: 'needs_you',
  set_aside: 'cancelled',
};

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What is happening in the thread right now, in a line, from its work items. */
export function nowText(record: CoreRecord): string {
  const of = (state: string) => record.items.filter((i) => i.state === state).length;
  if (record.items.length === 0) return 'no work has been started.';
  const moving = record.delivering === true;
  const parts = [
    of('working') > 0 ? `${count(of('working'), 'piece', 'pieces')} of work under way` : '',
    of('waiting') > 0 ? `${of('waiting')} waiting to start` : '',
    of('held') > 0 ? `${of('held')} held` : '',
    of('needs_operator') > 0 ? `${of('needs_operator')} waiting on you` : '',
    of('problem') > 0 ? `${of('problem')} with a problem` : '',
    // Finished work on its way to delivered is Mycroft's to move: the thread is at work.
    moving ? 'I am delivering the finished work' : '',
  ].filter(Boolean);
  return parts.length > 0 ? `${parts.join(', ')}.` : 'no work is under way right now.';
}

/** Where the thread stands, from its record alone: the brief, then its work and questions. */
export function statusText(record: CoreRecord): string {
  const pieces: StandingPiece[] = record.items.map((i) => ({
    title: i.title,
    state: STANDING_STATE[i.state] ?? i.state,
    result: i.result ?? null,
    reason: i.note ?? (i.state === 'set_aside' ? 'Set aside; what it had done is kept.' : null),
  }));
  const standing = standingText({
    title: record.title,
    now: nowText(record),
    pieces,
    questions: record.questions.map((question) => ({ where: null, question })),
    delivered: record.deliveries ?? [],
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
  /** The titles of the pieces of work the line acted on: stopped, held, or set going again. */
  pieces: string[];
}

const named = (titles: string[]) => titles.map((t) => `"${t}"`).join(', ');

/** What is said to a stop, hold or go. */
export function haltText(kind: 'stop' | 'hold' | 'go', f: HaltFacts): string {
  const n = f.pieces.length;
  if (kind === 'go')
    return n > 0
      ? `I have set ${n === 1 ? 'it' : `all ${n}`} going again: ${named(f.pieces)}. ${n === 1 ? 'It' : 'Each'} carries on from what it had already done.`
      : `Nothing in "${f.title}" is held, so there is nothing to set going.`;
  if (n === 0) return `Nothing is under way in "${f.title}", so there is nothing to ${kind}.`;
  return `I have ${kind === 'stop' ? 'stopped' : 'held'} ${n === 1 ? 'the work' : `all ${n} pieces of work`} in "${f.title}": ${named(f.pieces)}. What ${n === 1 ? 'it' : 'each'} had done so far is kept as it was. Nothing more happens here until you say "go".`;
}

export interface UndoFacts {
  /** The piece brought back, and the one that had taken its place; null when there was nothing to undo. */
  undone: { back: string; dropped: string; kept: string | null } | null;
}

/**
 * Whether the last thing done in a thread was a restart, which is the one
 * thing "undo" takes back. `turns` are the thread's turns of the core, oldest
 * first. A turn with nothing said (a worker's message dealt with in code and
 * only put on record) is not something done in the operator's sight, so it
 * does not stand between a restart and its undo; anything that was said does.
 */
export function lastWasRestart(turns: readonly { action: string; reply: string }[]): boolean {
  const last = turns.filter((t) => t.reply.trim() !== '').at(-1);
  return last?.action.split(',').includes('restart_work') === true;
}

/** What is said to an undo. */
export function undoText(f: UndoFacts): string {
  if (!f.undone) return 'The last thing I did here was not a restart, so there is nothing to undo.';
  const kept = f.undone.kept ? ` What the newer one had done is kept at ${f.undone.kept}.` : '';
  return `Undone. I have stopped "${f.undone.dropped}" and set it aside, and brought back "${f.undone.back}", which carries on from what it had already done.${kept}`;
}
