// "Where are we?" answered by Mycroft itself, at once, from what it has on
// record, never by waiting on a session. Pure: the facts are handed in.
//
// The operator, 2026-12-27 (thread 205): "where are we on the release pipeline
// stuff, what's happening" was handed to a session mid-turn and they waited.
// Mycroft is the system: it knows the plan, the pieces, their results, what is
// running and what waits on the operator, and says so without a model.

export type StatusAsk =
  /** A question about where things stand, and nothing else: Mycroft answers it alone. */
  | 'only'
  /** A status question that also asks for something only the session can give (advice, work). */
  | 'also';

const ASKS =
  /\b(where are we|where (do|does) (it|this|things) stand|what'?s (happening|going on|the status|the state|left|next)|what is (happening|going on|left)|status|progress|catch me up|update me|how('?s| is| are) (it|this|that|things) going|any news|what did (it|they|you) find|what('?s| is| are) (it|they|you|this|that|the session) (doing|up to|working on|on))\b/i;
// Words that ask for more than an account of where things stand.
const MORE =
  /\b(recommend\w*|suggest\w*|advice|advise|propose|should (we|i)|what would you|plan out|decide|fix|make|add|change|start|stop|deploy|merge|write|build|do it|go ahead)\b/i;

export function asksForStatus(line: string): StatusAsk | null {
  if (!ASKS.test(line)) return null;
  return MORE.test(line) ? 'also' : 'only';
}

export interface StandingPiece {
  title: string;
  state: string;
  /** What it came to, in a line, when it finished. */
  result: string | null;
  /** Why it is held or set aside. */
  reason: string | null;
}

export interface StandingFacts {
  title: string;
  /** What is happening right now, in a line. */
  now: string;
  pieces: StandingPiece[];
  /** The questions waiting on the operator here or under, oldest first. */
  questions: { where: string | null; question: string }[];
  /** Pull requests and deliveries, one line each. */
  delivered: string[];
  /** The newest thing its session said, with when. */
  latest: { text: string; at: string } | null;
}

const STATE_WORDS: Record<string, string> = {
  done: 'done',
  started: 'working',
  running: 'working',
  waiting: 'waiting to start',
  unstarted: 'waiting to start',
  held: 'held for you',
  set_aside: 'set aside for you',
  failed: 'failed',
  cancelled: 'left out',
  needs_you: 'waiting on you',
  idle: 'stopped, still open',
};

const line1 = (text: string, max = 200) => {
  const first = (text.split('\n').find((l) => l.trim()) ?? '').trim();
  return first.length > max ? `${first.slice(0, max - 1)}…` : first;
};

export function standingText(f: StandingFacts): string {
  const out = [`**Where "${f.title}" stands**`, '', `Now: ${f.now}`];
  if (f.pieces.length > 0) {
    const count = (s: string) => f.pieces.filter((p) => STATE_WORDS[p.state] === s).length;
    const parts = [
      'done',
      'working',
      'waiting to start',
      'waiting on you',
      'held for you',
      'set aside for you',
    ]
      .map((s) => (count(s) > 0 ? `${count(s)} ${s}` : null))
      .filter(Boolean);
    out.push('', `Pieces: ${f.pieces.length}${parts.length ? ` (${parts.join(', ')})` : ''}`);
    f.pieces.forEach((p, i) => {
      const detail = p.result ?? p.reason;
      out.push(
        `${i + 1}. ${p.title}: ${STATE_WORDS[p.state] ?? p.state}${detail ? `. ${line1(detail)}` : ''}`,
      );
    });
  }
  if (f.questions.length > 0) {
    out.push('', `Waiting on you (${f.questions.length}):`);
    for (const [i, q] of f.questions.entries())
      out.push(`${i + 1}. ${q.where ? `(in "${q.where}") ` : ''}${line1(q.question, 160)}`);
  }
  if (f.delivered.length > 0) out.push('', 'Pull requests:', ...f.delivered.map((d) => `- ${d}`));
  if (f.latest)
    out.push('', `Latest from its session (${f.latest.at}): ${line1(f.latest.text, 300)}`);
  return out.join('\n');
}
