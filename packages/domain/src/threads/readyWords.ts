// Whether a message a session sent to Mycroft says, plainly, that its work is
// finished. A session finished its branch and said so three times with
// send_message ("ready to merge: repo, branch, commit; I am not allowed to
// merge or push") and never called report_result, so nothing looked at its
// work (2026-12-29). Such a message is taken as the session finishing. Only
// the plain cases are read here, in code; anything else is left to whoever
// reads the message. Pure.

// The work is said to be ready or finished.
const READY = new RegExp(
  [
    'ready (to|for) (be )?(merge|merged|merging|review|reviewed|delivery|delivered|push|pushed|pushing|land|ship|you)',
    '(work|task|piece|branch|change|changes|fix|everything|all|it|this) (is|are|has been|have been) (now )?(done|finished|complete|completed|committed)',
    "(i have|i've|i am|i'm) (now )?(finished|done|completed)",
    '(finished|completed) (the|my|this|all) (work|task|piece|changes?)',
    'work (is )?complete',
    'done and committed',
    'nothing (more|left|else) to do',
  ]
    .map((p) => `(${p})`)
    .join('|'),
  'i',
);

// Words that make it something else: not yet, nearly, a condition, a stop.
const NOT_YET =
  /\b(not (yet |quite )?(ready|done|finished|complete|completed|committed)|(isn't|aren't|is not|are not) (yet )?(ready|done|finished|complete)|will be ready|ready (once|when|after|if)|almost|nearly|partly|partially|blocked|cannot finish|can't finish|could not finish|unable to finish|failed to)\b/i;

/**
 * Whether a message plainly says the sender's work is finished: it says so,
 * asks nothing, and does not say "not yet". "I am not allowed to merge or
 * push" beside it changes nothing: a session never merges or pushes.
 */
export function saysReady(text: string): boolean {
  if (text.includes('?')) return false;
  return READY.test(text) && !NOT_YET.test(text);
}

/** A message's text as it is compared with another: the same words are the same message. */
export const messageKey = (text: string): string => text.toLowerCase().replace(/\s+/g, ' ').trim();
