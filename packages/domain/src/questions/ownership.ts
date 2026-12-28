// Which questions a session answers for, and how they are closed. Pure, so the
// rules can be tested without a database or a model.
//
// The operator, 2026-12-28 (thread 226): questions 36, 37, 40 and 47 kept
// saying "needs you" though he had answered all four by typing in the thread
// and the sessions had done the work. His lines went to the session as
// prompts (right: several real asks were open), but nothing marked the
// questions they answered, and when the asking session was replaced or ended
// its questions were neither closed nor carried over. So:
//
//   replaced        the fresh session is told its predecessor's open questions
//                   in its handover and owns them from then on (bridge takeOver)
//   a typed line    goes to the session as before; the open questions its chain
//                   owns are checked against the line, and those it answers are
//                   marked answered with his line, and the session told which
//   a turn ends     its own open questions that its closing words show settled
//                   are closed
//   ended for good  a session that ends with nobody taking over withdraws its
//                   questions, saying so, so "needs you" never points at it
//
// Only questions the session itself answers for are touched: ones whose
// options have Mycroft carry something out (built work to deliver, a step to
// release) wait on the operator whatever becomes of the session.

export interface QuestionLike {
  id: number;
  session_id: number | null;
  status: string;
  question: string;
  options: unknown;
}

/** Answered in words, by the session that asked: no option has Mycroft carry anything out. */
export function answeredInWords(q: Pick<QuestionLike, 'options'>): boolean {
  const options = Array.isArray(q.options) ? (q.options as { action?: { do?: string } }[]) : [];
  return options.every((o) => !o?.action || o.action.do === 'reply');
}

/** The open questions asked by any session in `chain` that its words, or his words to it, can settle. */
export function ownedOpen<T extends QuestionLike>(rows: T[], chain: number[]): T[] {
  const ids = new Set(chain);
  return rows.filter(
    (q) =>
      q.status === 'open' && q.session_id !== null && ids.has(q.session_id) && answeredInWords(q),
  );
}

/** Its own open questions a reply may settle: not the one that reply itself puts to him. */
export function settleableByReply<T extends QuestionLike>(
  rows: T[],
  sessionId: number,
  raised: string | null,
): T[] {
  const asked = raised?.trim();
  return ownedOpen(rows, [sessionId]).filter((q) => !asked || q.question.trim() !== asked);
}

export type SettleMode = 'line' | 'reply';

const SYSTEM: Record<SettleMode, string> = {
  line: [
    'The operator typed a line to a coding session. The session has open questions waiting on him.',
    'Say which of them the line answers. A question is answered only when the line plainly gives what it asks for: the choice, the yes or no, the go-ahead or the refusal, or the information asked for.',
    'A line about something else, or one that only touches the subject, does not answer it. When unsure, leave the question out.',
    'For each answered question give its number n and why: a few plain words on how the line answers it, written to the operator, so call him "you" and the session "the session".',
  ].join('\n'),
  reply: [
    'A coding session ended its turn with the message below. It has open questions waiting on the operator.',
    'Say which of them its message shows are settled: it got the answer another way, it did or dropped what the question was about, or it says the question no longer matters.',
    'A message that still waits on the answer, asks it again, or says nothing about it does not settle it. When unsure, leave the question out.',
    'For each settled question give its number n and why: a few plain words on what settled it, written to the operator, so call him "you" and the session "the session".',
  ].join('\n'),
};

export const SETTLE_SCHEMA = {
  type: 'object',
  properties: {
    settled: {
      type: 'array',
      items: {
        type: 'object',
        properties: { n: { type: 'integer' }, why: { type: 'string' } },
        required: ['n'],
      },
    },
  },
  required: ['settled'],
};

const clip = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

// DISPLAY CHOICES, not measured: how much of each question and of the line or
// reply the model is shown. Enough for a question with its context and a
// long closing message.
const QUESTION_SHOWN = 800;
const TEXT_SHOWN = 4_000;

/** What the model is asked: the open questions, numbered, and the line or reply. */
export function settlePrompt(
  questions: Pick<QuestionLike, 'question'>[],
  text: string,
  mode: SettleMode,
): { system: string; prompt: string } {
  const tag = mode === 'line' ? 'operator_line' : 'session_message';
  return {
    system: SYSTEM[mode],
    prompt: [
      '<open_questions>',
      ...questions.map((q, i) => `${i + 1}. ${clip(q.question.trim(), QUESTION_SHOWN)}`),
      '</open_questions>',
      `<${tag}>\n${clip(text.trim(), TEXT_SHOWN)}\n</${tag}>`,
    ].join('\n'),
  };
}

/** The questions the model took as settled. Numbers it was not given, or anything unreadable, settle nothing. */
export function readSettled<T>(answer: unknown, questions: T[]): { q: T; why: string }[] {
  const list = (answer as { settled?: unknown } | null)?.settled;
  if (!Array.isArray(list)) return [];
  const out: { q: T; why: string }[] = [];
  const seen = new Set<number>();
  for (const item of list) {
    const n = (item as { n?: unknown })?.n;
    if (typeof n !== 'number' || !Number.isInteger(n) || seen.has(n)) continue;
    const q = questions[n - 1];
    if (q === undefined) continue;
    seen.add(n);
    const why = (item as { why?: unknown }).why;
    out.push({ q, why: typeof why === 'string' ? why.trim() : '' });
  }
  return out;
}

const firstLine = (text: string) =>
  clip((text.split('\n').find((l) => l.trim()) ?? '').trim(), 140);

/** Told to the session with his line: which of its questions the line was taken to answer. */
export function takenToAnswer(answered: Pick<QuestionLike, 'id' | 'question'>[]): string {
  if (answered.length === 0) return '';
  const list = answered.map((q) => `question ${q.id} ("${firstLine(q.question)}")`);
  return `Mycroft: this line was taken as the operator's answer to your ${list.length === 1 ? '' : `${list.length} `}open ${list.length === 1 ? 'question' : 'questions'}: ${list.join('; ')}. ${list.length === 1 ? 'It is' : 'They are'} marked answered. If the line does not in fact answer one, ask it again, and say why.`;
}

/** Said to the operator in the thread: which of the waiting questions his line answered. */
export function answeredByLine(answered: Pick<QuestionLike, 'id' | 'question'>[]): string {
  if (answered.length === 0) return '';
  return answered.length === 1
    ? `Taken as your answer to question ${answered[0]?.id} ("${firstLine(answered[0]?.question ?? '')}"), which is closed.`
    : `Taken as your answer to ${answered.length} questions, now closed: ${answered.map((q) => `${q.id} ("${firstLine(q.question)}")`).join('; ')}.`;
}

export const LINE_OUTCOME = 'Answered by your line in the thread, which went to its session.';
export const replyOutcome = (why: string) =>
  `Its session's own words settled it${why ? `: ${why}` : '.'}`;
export const GONE_OUTCOME =
  'Its session ended and no session took over, so nothing waits on this any more. Say it in the thread to start the work again.';
