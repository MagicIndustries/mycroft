// When Mycroft's core writes a message about a piece of work that came to
// rest, and when it says nothing yet. The operator (2026-12-29), after four
// small pieces produced four "That is done" messages inside two minutes: he
// wants to be kept up to speed, not interrupted. The Work list shows every
// piece as it finishes; a message is written when something needs him, when
// something went wrong, when a whole plan's or line's work is finished, at
// the steps of delivery that change what he can do (deliver.service.ts says
// those), and whenever he asks. Findings he asked for are told at once.
//
// The rule is here, in code; the wording is the model's. Pure: the facts are
// handed in.

/** What is done about a piece that came to rest. */
export type Telling =
  /** Tell the operator of this piece now. */
  | 'tell'
  /** It is the last of its plan or line: tell the operator once what the whole came to. */
  | 'tell_group'
  /** Say nothing: the Work list shows it, and something later speaks for it. */
  | 'quiet';

export interface TellingFacts {
  /** How the piece came to rest: done, problem, needs_operator. */
  state: string;
  /**
   * Its result is something the operator asked to be told or shown: the core
   * marked its order so (research, a question answered, a file to see), or,
   * outside a plan, its worker reported findings.
   */
  findings: boolean;
  /** It is a fix Mycroft started on the way to delivering (order.fix): delivery speaks for it. */
  fix: boolean;
  /** How many other pieces of the same plan or line are still to finish. */
  others: number;
  /** How many pieces the plan or line has in all, this one included. */
  group: number;
  /** The thread is handed over now that this is finished: the handover says what was made. */
  handover: boolean;
}

/**
 * Whether the operator is told of a piece that came to rest.
 *
 * - Anything but finished (a problem, a question for them) is told at once.
 * - Findings they asked for are told at once.
 * - A fix on the way to delivery is not told: the delivery's own steps are.
 * - While other pieces of the same plan or line are still under way, nothing
 *   is said.
 * - The last piece of its plan or line: nothing when the thread is handed
 *   over at once (the handover is the telling), otherwise one message for the
 *   whole.
 */
export function telling(f: TellingFacts): Telling {
  if (f.state !== 'done') return 'tell';
  if (f.findings) return 'tell';
  if (f.fix) return 'quiet';
  if (f.others > 0) return 'quiet';
  if (f.handover) return 'quiet';
  return f.group > 1 ? 'tell_group' : 'tell';
}

/** One piece of a plan or line, as the telling of the whole lists it. */
export interface GroupPiece {
  title: string;
  state: string;
  /** What it reported, or why it stands as it does. */
  result: string | null;
}

/**
 * What the core's model is told when the last piece of a plan or a line
 * finishes: every piece with what it came to, to be told once as a whole.
 */
export function groupHappened(what: 'plan' | 'line', pieces: readonly GroupPiece[]): string {
  const whole = what === 'plan' ? "the thread's plan" : 'what the operator asked for in one line';
  return [
    `The last piece of ${whole} has finished: all ${pieces.length} pieces of it have now come to rest. Nothing was said to the operator as each of the others finished, so tell them now, once and briefly, what the whole came to and where what was made is. Do not write one message for each piece.`,
    '',
    'The pieces and what each came to:',
    ...pieces.map(
      (p) =>
        `- ${p.title} [${p.state.replace('_', ' ')}]: ${p.result?.trim() || '(nothing on record)'}`,
    ),
  ].join('\n');
}

/**
 * Whether work came to rest with nothing said since: a piece finished after
 * the thread's last turn. The check after a restart hands over a thread that
 * became ready with nobody there, and not one whose work was told long ago.
 */
export function restedUnspoken(lastFinishedAt: Date | null, lastTurnAt: Date | null): boolean {
  if (lastFinishedAt === null) return false;
  return lastTurnAt === null || lastFinishedAt.getTime() > lastTurnAt.getTime();
}
