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
  /\b(where are we|where (do|does) (it|this|things) stand|what'?s (happening|going on|the status|the state|left|next)|what is (happening|going on|left)|catch me up|update me|how('?s| is| are) (it|this|that|things) going|any news|what did (it|they|you) find|what('?s| is| are) (it|they|you|this|that|the session) (doing|up to|working on|on))\b/i;
// Words that ask for more than an account of where things stand.
const MORE =
  /\b(recommend\w*|suggest\w*|advice|advise|propose|should (we|i)|what would you|plan out|decide|fix|make|add|change|start|stop|deploy|merge|write|build|do it|go ahead)\b/i;

// "status" or "progress" on its own asks for it; inside a sentence it is
// usually part of an instruction (thread 204, 2026-12-28: "…saving any
// preferences or progress…" was taken for a status question).
const BARE_ASK = /^\s*(status|progress)(\s+(update|report|check))?\s*[?.!]*\s*$/i;

export function asksForStatus(line: string): StatusAsk | null {
  if (!ASKS.test(line) && !BARE_ASK.test(line)) return null;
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

// How each state is shown, and which group it falls in. The operator,
// 2026-12-28: the account was a dump where done and not done were hard to tell
// apart, so it is a table, grouped, with what still needs doing at the top.
type Group = 'attention' | 'working' | 'todo' | 'done' | 'dropped';
const GROUPS: Group[] = ['attention', 'working', 'todo', 'done', 'dropped'];
const GROUP_WORDS: Record<Group, string> = {
  attention: 'need you',
  working: 'working',
  todo: 'to do',
  done: 'done',
  dropped: 'left out',
};
const STATES: Record<string, { group: Group; label: string }> = {
  needs_you: { group: 'attention', label: '⚠ waiting on you' },
  held: { group: 'attention', label: '⚠ held for you' },
  set_aside: { group: 'attention', label: '⚠ set aside for you' },
  failed: { group: 'attention', label: '✗ failed' },
  stuck: { group: 'attention', label: '⚠ stuck' },
  started: { group: 'working', label: '● working' },
  running: { group: 'working', label: '● working' },
  waiting: { group: 'todo', label: '◷ waiting to start' },
  unstarted: { group: 'todo', label: '○ not started' },
  idle: { group: 'todo', label: '○ stopped, still open' },
  stale: { group: 'todo', label: '○ gone quiet' },
  done: { group: 'done', label: '✓ done' },
  cancelled: { group: 'dropped', label: '– left out' },
};
const stateOf = (state: string) => STATES[state] ?? { group: 'todo' as const, label: state };

const line1 = (text: string, max = 200) => {
  const first = (text.split('\n').find((l) => l.trim()) ?? '').trim();
  return first.length > max ? `${first.slice(0, max - 1)}…` : first;
};
// DISPLAY CHOICE, not measured: how much of a piece's result fits a table cell
// and still reads at a glance. The whole result is in the piece's own thread.
const CELL = 140;
/** The first line of a text, made safe for one markdown table cell. */
const cell = (text: string, max = CELL) => line1(text, max).replace(/\|/g, '\\|');

export function standingText(f: StandingFacts): string {
  const out = [`**Where "${f.title}" stands**`, '', `Now: ${f.now}`];
  const rows: { group: Group; status: string; item: string; detail: string }[] = [
    ...f.questions.map((q) => ({
      group: 'attention' as const,
      status: '⚠ question for you',
      item: cell(`${q.where ? `(in "${q.where}") ` : ''}${q.question}`, 200),
      detail: '',
    })),
    ...f.pieces.map((p) => {
      const { group, label } = stateOf(p.state);
      const detail = p.result ?? p.reason;
      return { group, status: label, item: cell(p.title, 100), detail: detail ? cell(detail) : '' };
    }),
  ];
  if (rows.length > 0) {
    const counts = GROUPS.map((g) => [g, rows.filter((r) => r.group === g).length] as const)
      .filter(([, n]) => n > 0)
      .map(([g, n]) => `${n} ${n === 1 && g === 'attention' ? 'needs you' : GROUP_WORDS[g]}`);
    out.push(
      '',
      `**${counts.join(' · ')}**`,
      '',
      '| Status | Item | Detail |',
      '| --- | --- | --- |',
      // Still to do first: what needs him, then what is under way, then what waits; done last.
      ...GROUPS.flatMap((g) =>
        rows
          .filter((r) => r.group === g)
          // What needs him is in bold, so it stands out from the rest of the table.
          .map((r) =>
            g === 'attention'
              ? `| **${r.status}** | **${r.item}** | ${r.detail} |`
              : `| ${r.status} | ${r.item} | ${r.detail} |`,
          ),
      ),
    );
  }
  if (f.delivered.length > 0) out.push('', 'Pull requests:', ...f.delivered.map((d) => `- ${d}`));
  if (f.latest)
    out.push('', `Latest from its session (${f.latest.at}): ${line1(f.latest.text, 300)}`);
  return out.join('\n');
}
