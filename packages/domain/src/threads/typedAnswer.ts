// Where a line typed in a thread goes when questions are waiting on the
// operator there or in a thread under it. Pure, so the routing can be tested.
//
// The operator, 2026-12-27 (thread 205): "1" typed in a parent, meant for its
// child's question, answered the parent's three old questions with the words
// "1" (without doing what their option 1 said) and started a session that did
// not know what "1" meant. Typing in a parent or a child must just work, and
// anything shown for an answer is numbered.
//
//   one question open    the line answers it: a leading number picks that
//                        option ("2", or "2: and keep news out" with words);
//                        anything else is an answer in words
//   several open         "N: ..." answers question N the same way; anything
//                        else gets the numbered list back, and goes nowhere

export interface OpenQuestion {
  id: number;
  /** Where it was asked, when that is not the thread typed in. */
  where: string | null;
  question: string;
  options: { label: string }[];
  /** Built work waiting on the operator: the whole line goes to it, its own numbers and all. */
  settle: boolean;
}

export type Routed = { to: number; option?: number; text?: string } | { list: string };

const firstLine = (text: string) => {
  const line = text.split('\n').find((l) => l.trim()) ?? text;
  return line.length > 140 ? `${line.slice(0, 139)}…` : line;
};

function into(q: OpenQuestion, line: string): Routed {
  if (q.settle) return { to: q.id, text: line };
  const m = /^\s*(\d+)\s*(?:[:.)\-–]\s*([\s\S]*))?$/.exec(line);
  const n = m ? Number(m[1]) : 0;
  if (m && n >= 1 && n <= q.options.length) {
    const rest = (m[2] ?? '').trim();
    return { to: q.id, option: n, ...(rest ? { text: rest } : {}) };
  }
  return { to: q.id, text: line.trim() };
}

/** The open questions as a numbered list, with each one's options, and how to answer. */
export function questionList(open: OpenQuestion[]): string {
  return [
    `${open.length} questions are waiting on you here. Answer one by its number: "2: 1" picks option 1 of question 2, "2: your words" answers it in words.`,
    '',
    ...open.flatMap((q, i) => [
      `${i + 1}. ${q.where ? `(in "${q.where}") ` : ''}${firstLine(q.question)}`,
      ...(q.settle
        ? ['    Answer with its piece numbers, e.g. "' + (i + 1) + ': 1: deliver it".']
        : q.options.map((o, j) => `    ${j + 1}. ${o.label}`)),
    ]),
  ].join('\n');
}

export function routeTyped(line: string, open: OpenQuestion[]): Routed {
  const [only] = open;
  if (open.length === 1 && only) return into(only, line);
  const m = /^\s*(\d+)\s*[:.)\-–]\s*([\s\S]+)$/.exec(line);
  const n = m ? Number(m[1]) : 0;
  const q = open[n - 1];
  if (m && q && (m[2] ?? '').trim()) return into(q, (m[2] ?? '').trim());
  return { list: questionList(open) };
}
