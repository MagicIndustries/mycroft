import type { GeneralAnswer } from '../threads/generalLine.js';
import type { GeneralCase } from './generalLineCases.js';

// Marking one answer of Mycroft's own agent against what a good reading of the
// line gives. Pure, so the marking itself can be tested.

// A command, with the spacing and case that do not matter taken out. What is
// sent to a thread as words is compared loosely: the same words, any case,
// without the punctuation around them.
const flat = (line: string) =>
  line
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/[.!"']+$/g, '');

/** Null when the answer is good; else what is wrong with it, in words. */
export function mark(test: GeneralCase, answer: GeneralAnswer): string | null {
  if (answer.kind !== test.kind) return `read as ${answer.kind}, not ${test.kind}`;
  if (test.kind === 'console' && test.lines) {
    const got = answer.kind === 'console' ? answer.lines.map(flat).sort() : [];
    const want = test.lines.map(flat).sort();
    if (got.length !== want.length || got.some((line, i) => line !== want[i]))
      return `gave ${got.join(' | ') || 'no commands'}, not ${want.join(' | ')}`;
  }
  if (test.says && (answer.kind === 'question' || answer.kind === 'console')) {
    const reply = answer.reply.toLowerCase();
    const missing = test.says.filter((word) => !reply.includes(word.toLowerCase()));
    if (missing.length > 0) return `the reply does not mention ${missing.join(', ')}`;
  }
  return null;
}

export interface TrialRow {
  model: string;
  ok: boolean;
  durationMs: number;
  tokensIn: number | null;
  tokensOut: number | null;
  costMicros: number | null;
  error: string | null;
}
export interface ModelSummary {
  model: string;
  cases: number;
  passed: number;
  /** Calls that did not come back at all: an error or no readable answer. */
  failedToAnswer: number;
  medianMs: number;
  tokensIn: number | null;
  tokensOut: number | null;
  costMicros: number | null;
}

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length === 0
    ? 0
    : sorted.length % 2
      ? (sorted[mid] as number)
      : Math.round(((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2);
};
// A total only when every row has the figure: a part total would read as the whole.
const total = (values: (number | null)[]) =>
  values.every((v) => v !== null)
    ? values.reduce<number>((sum, v) => sum + (v as number), 0)
    : null;

/** One line per model: how many it got right, how long it took, what it used. */
export function summarise(rows: TrialRow[]): ModelSummary[] {
  const models = [...new Set(rows.map((r) => r.model))];
  return models.map((model) => {
    const mine = rows.filter((r) => r.model === model);
    return {
      model,
      cases: mine.length,
      passed: mine.filter((r) => r.ok).length,
      failedToAnswer: mine.filter((r) => r.error !== null).length,
      medianMs: median(mine.map((r) => r.durationMs)),
      tokensIn: total(mine.map((r) => r.tokensIn)),
      tokensOut: total(mine.map((r) => r.tokensOut)),
      costMicros: total(mine.map((r) => r.costMicros)),
    };
  });
}
