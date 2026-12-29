// Where a line typed in a thread goes when questions are waiting on the
// operator there or in a thread under it. Pure, so the routing can be tested.
//
// The operator, 2026-12-27 (thread 205): "1" typed in a parent, meant for its
// child's question, answered the parent's three old questions with the words
// "1" (without doing what their option 1 said) and started a session that did
// not know what "1" meant. Typing in a parent or a child must just work, and
// anything shown for an answer is numbered.
//
// The operator, 2026-12-28 (thread 205): "where would I find the android app
// id?" was swallowed by the list of waiting questions and reached nobody; then,
// having answered both by their cards, he answered them again from that list
// ("1: 2, 2: 1"), which went to the session as a prompt. A question or an
// instruction is never taken for an answer, several answers go in one line,
// and answering what is already answered says so instead of passing it on.
//
//   one question open    the line answers it: a leading number picks that
//                        option ("2", or "2: and keep news out" with words);
//                        other words answer it, unless they ask something
//   several open         "N: ..." answers question N the same way, and
//                        "1: 2, 2: 1" answers several; a bare number or a
//                        short "yes" gets the numbered list back; anything
//                        else is not an answer and is passed on
//   asking something     passed on as it would be with nothing open, with a
//                        reminder of what still waits
//   one real ask         several open, but all but one are questions a
//                        session left in its closing words here: those give
//                        way to the line, which answers the one real ask
//
// The operator, 2026-12-28 (thread 226): his feedback on a script he was asked
// to approve went to the session as a prompt, because a question from the
// session's closing words was open beside it; the approval card stayed up
// though the session had his answer and was acting on it.

export interface OpenQuestion {
  id: number;
  /** Where it was asked, when that is not the thread typed in. */
  where: string | null;
  question: string;
  options: { label: string }[];
  /** Built work waiting on the operator: the whole line goes to it, its own numbers and all. */
  settle: boolean;
  /** Read from a session's closing words in the thread typed in: it gives way to whatever he types there. */
  fromReply?: boolean;
}

export type Answer = { to: number; option?: number; text?: string };
export type Routed =
  | Answer
  | { many: Answer[] }
  | { list: string }
  /** Not an answer: it goes where it would with nothing open, with this reminder. */
  | { pass: string };

const firstLine = (text: string) => {
  const line = text.split('\n').find((l) => l.trim()) ?? text;
  return line.length > 140 ? `${line.slice(0, 139)}…` : line;
};

/** A line that asks something rather than answers: it ends in a question mark or opens like a question. */
export function asksSomething(line: string): boolean {
  const t = line.trim();
  return (
    /\?\s*$/.test(t) ||
    /^((where|what|why|how|who|when|which)\b|(can|could|would|should|will|do|does)\s+(you|we|i)\b|(is|are)\s+(it|this|that|there|we|you)\b)[^:]*$/i.test(
      t.split('\n')[0] ?? '',
    )
  );
}

// Short replies that answer something but do not say which question.
const BARE =
  /^\s*(\d+|y|yes|yeah|yep|ok|okay|no|nope|n|sure|go|go ahead|do it|later|not yet)\s*[.!]?\s*$/i;

function into(q: OpenQuestion, line: string): Answer {
  if (q.settle) return { to: q.id, text: line };
  const m = /^\s*(\d+)\s*(?:[:.)\-–]\s*([\s\S]*))?$/.exec(line);
  const n = m ? Number(m[1]) : 0;
  if (m && n >= 1 && n <= q.options.length) {
    const rest = (m[2] ?? '').trim();
    return { to: q.id, option: n, ...(rest ? { text: rest } : {}) };
  }
  return { to: q.id, text: line.trim() };
}

/** "1: 2, 2: 1" or one "N: ..." per line: each piece's question number and what follows it. */
export function answerPieces(line: string): { n: number; rest: string }[] | null {
  const pieces = line
    .split(/\n|[,;](?=\s*\d+\s*[:.)\-–])/)
    .map((p) => p.trim())
    .filter(Boolean);
  const out: { n: number; rest: string }[] = [];
  for (const p of pieces) {
    const m = /^(\d+)\s*[:.)\-–]\s*([\s\S]+)$/.exec(p);
    if (!m) return null;
    out.push({ n: Number(m[1]), rest: (m[2] ?? '').trim() });
  }
  return out.length > 0 ? out : null;
}

/** The open questions as a numbered list, with each one's options, and how to answer. */
export function questionList(open: OpenQuestion[], intro?: string): string {
  return [
    intro ??
      `${open.length} questions are waiting on you here. Answer one by its number: "2: 1" picks option 1 of question 2, "2: your words" answers it in words, "1: 2, 2: 1" answers both. Answering a card, here or in its own thread, does the same.`,
    '',
    ...open.flatMap((q, i) => [
      `${i + 1}. ${q.where ? `(in "${q.where}") ` : ''}${firstLine(q.question)}`,
      ...(q.settle
        ? ['    Answer with its piece numbers, e.g. "' + (i + 1) + ': 1: deliver it".']
        : q.options.map((o, j) => `    ${j + 1}. ${o.label}`)),
    ]),
  ].join('\n');
}

function reminder(open: OpenQuestion[]): string {
  return open.length === 1
    ? `A question still waits on you here: ${firstLine(open[0]?.question ?? '')}`
    : questionList(open, `${open.length} questions still wait on you here:`);
}

export function routeTyped(line: string, open: OpenQuestion[]): Routed {
  if (asksSomething(line)) return { pass: reminder(open) };
  const [only] = open;
  if (open.length === 1 && only) return into(only, line);
  // Built work takes its own piece numbers, so a line for it is one answer.
  const pieces = answerPieces(line);
  if (pieces && pieces.every((p) => open[p.n - 1])) {
    const first = open[(pieces[0]?.n ?? 0) - 1];
    if (first?.settle) {
      const m = /^\s*\d+\s*[:.)\-–]\s*([\s\S]+)$/.exec(line);
      return into(first, (m?.[1] ?? '').trim());
    }
    const answers = pieces.map((p) => into(open[p.n - 1] as OpenQuestion, p.rest));
    return answers.length === 1 ? (answers[0] as Answer) : { many: answers };
  }
  // Closing-words questions here give way to the line, so one real ask left is the one it answers.
  const asks = open.filter((q) => !(q.fromReply && q.where === null));
  const [ask] = asks;
  if (!pieces && asks.length === 1 && ask) return into(ask, line);
  if (pieces || BARE.test(line)) return { list: questionList(open) };
  return { pass: reminder(open) };
}

/** A line made only of answers by number ("1: 2, 2: 1", "2"), as typed from an old list. */
export function looksLikeAnswers(line: string): boolean {
  return answerPieces(line) !== null || /^\s*\d+\s*$/.test(line);
}

export interface AnsweredQuestion {
  where: string | null;
  question: string;
  answer: string;
  at: string;
}

/** Said when a line answers questions by number but every one around has already been answered. */
export function alreadyAnswered(done: AnsweredQuestion[]): string {
  return [
    done.length === 1
      ? 'That is already answered, so nothing more is needed:'
      : `Those are already answered (${done.length}), so nothing more is needed:`,
    '',
    ...done.map(
      (d, i) =>
        `${i + 1}. ${d.where ? `(in "${d.where}") ` : ''}${firstLine(d.question)}\n    You answered "${firstLine(d.answer)}" at ${d.at}.`,
    ),
  ].join('\n');
}
