import { askClaude } from '../ownCall/ask.js';

// Mycroft reads a line first, says something back at once, and decides what
// becomes of it, when the thread's session is busy.
//
// The operator, 2026-12-27/28 (threads 205, 191): "mycroft should be able to
// accept my prompts and process them, and then tell me if there's an issue
// that needs to be waited on, it feels like my prompts in a thread are being
// queued up for whatever agents are working on that thread instead of all
// going to mycroft and him responding then working out how to best process
// the prompt". Lines asking where things stand, and answers to waiting
// questions, are already handled by code (standing.ts, typedAnswer.ts); this
// is for everything else typed while the session is in the middle of work.
//
//   answer      Mycroft can say it from what it has on record: it does, and
//               the session is not disturbed
//   pass        it is for the session's current work: passed on, read
//               between steps
//   interrupt   it changes or stops what the session is doing: the session
//               is stopped and started again on it
//   parallel    it is separate work: it starts as its own thread at once
//               rather than waiting for this session to finish

export const DESK_ROUTES = ['answer', 'pass', 'interrupt', 'parallel'] as const;
export type DeskRoute = (typeof DESK_ROUTES)[number];

export interface DeskFacts {
  line: string;
  thread: string;
  /** The command its session is running right now, when on record. */
  doing: string | null;
  /** What its session was asked to do. */
  task: string | null;
  /** Where the thread stands, from Mycroft's records (standingText). */
  standing: string;
  /** The operator's recent answers in the thread's chain. */
  decisions: { question: string; answer: string }[];
}

export interface DeskCall {
  route: DeskRoute;
  /** What Mycroft says back to the operator at once. */
  reply: string;
  /** For parallel: a short title for the new thread. */
  title: string | null;
}

// PLACEHOLDER, not measured: how long the operator waits for Mycroft's own
// read of a line before it is simply passed on. The risk describer, on the
// same model, answered in 2.6 s in a trial (2026-12-27).
const DESK_TIMEOUT_MS = 12_000;
const deskModel = () => process.env['MYCROFT_DESK_MODEL'] || 'haiku';

const SYSTEM = [
  "You are Mycroft, the operator's orchestrator. He typed a line into a thread whose coding session is busy working right now (never say it is idle or has nothing running). Decide what happens to it and say so to him at once.",
  'route:',
  '- answer: the records or what the session is running now fully answer it (what it is doing, where things stand, what he already decided, what the session last said); then do not disturb the session. Put the answer in reply. Never guess or make up facts; if the records do not hold the answer, do not choose answer.',
  "- pass: it is for the session's current work (a question about its work, a detail to take into account, a go-ahead). The session reads it between steps.",
  '- interrupt: it changes, redirects or stops what the session is doing right now (stop, instead, cancel, change of plan, that is wrong).',
  '- parallel: it is separate work that does not depend on what the session is doing and should not wait for it. title is a short name for it (at most 8 words).',
  'reply: one to three plain sentences to the operator, in the first person as Mycroft. Say what you understood and what you are doing with it. For answer, give the answer. No "Got it", no filler, no markdown headings.',
].join('\n');

const SCHEMA = {
  type: 'object',
  properties: {
    route: { type: 'string', enum: [...DESK_ROUTES] },
    reply: { type: 'string' },
    title: { type: 'string' },
  },
  required: ['route', 'reply'],
};

const clip = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

export function deskPrompt(f: DeskFacts): string {
  return [
    `<thread>${f.thread}</thread>`,
    `<session_is_running_now>${f.doing ?? 'busy (the exact step is not on record)'}</session_is_running_now>`,
    f.task ? `<session_task>${clip(f.task, 600)}</session_task>` : '',
    `<records>\n${clip(f.standing, 4000)}\n</records>`,
    f.decisions.length > 0
      ? `<his_answers>\n${f.decisions
          .slice(0, 8)
          .map((d, i) => `${i + 1}. ${clip(d.question, 300)} → ${clip(d.answer, 200)}`)
          .join('\n')}\n</his_answers>`
      : '',
    `<line>\n${clip(f.line, 3000)}\n</line>`,
  ]
    .filter(Boolean)
    .join('\n');
}

/** Read the model's answer; null when it is not usable, so the line is simply passed on. */
export function readDesk(answer: unknown): DeskCall | null {
  const a = answer as { route?: unknown; reply?: unknown; title?: unknown } | null;
  if (!a || typeof a.reply !== 'string' || !a.reply.trim()) return null;
  if (!DESK_ROUTES.includes(a.route as DeskRoute)) return null;
  const route = a.route as DeskRoute;
  const title = typeof a.title === 'string' && a.title.trim() ? clip(a.title.trim(), 60) : null;
  if (route === 'parallel' && !title) return null;
  return { route, reply: a.reply.trim(), title };
}

/** Mycroft's read of a line typed while the session is busy; null when it could not be made in time. */
export async function readLine(f: DeskFacts): Promise<DeskCall | null> {
  const asked = await askClaude({
    job: 'desk',
    model: deskModel(),
    system: SYSTEM,
    prompt: deskPrompt(f),
    schema: SCHEMA,
    timeoutMs: DESK_TIMEOUT_MS,
  }).catch(() => null);
  return asked?.ok ? readDesk(asked.answer) : null;
}
