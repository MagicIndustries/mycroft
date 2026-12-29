// Tokens a session's model calls have used, as its provider counts them.
// Plain data and arithmetic, shared by the server that reads them and the
// console that shows them.

export interface TokenUse {
  /** Read fresh, at full price. */
  input: number;
  /** Read fresh and kept by the provider for re-reading. */
  cacheWrite: number;
  /** Re-read from what the provider kept: the conversation so far, sent again with each call. */
  cacheRead: number;
  output: number;
  calls: number;
}

export const NO_TOKENS: TokenUse = { input: 0, cacheWrite: 0, cacheRead: 0, output: 0, calls: 0 };

export const addTokens = (a: TokenUse, b: TokenUse): TokenUse => ({
  input: a.input + b.input,
  cacheWrite: a.cacheWrite + b.cacheWrite,
  cacheRead: a.cacheRead + b.cacheRead,
  output: a.output + b.output,
  calls: a.calls + b.calls,
});

export const totalTokens = (use: TokenUse) =>
  use.input + use.cacheWrite + use.cacheRead + use.output;

/**
 * Tokens that were new to the model: everything but re-reads. A session
 * re-reads its whole conversation on every call, so re-reads grow with how
 * long it runs, not with how much it does (93% of the RN notes test's 29
 * million tokens, 2026-12-26), and a limit on the total mostly measures that.
 */
export const newTokens = (use: TokenUse) => use.input + use.cacheWrite + use.output;

const count = (n: number) =>
  n >= 1_000_000
    ? `${(n / 1_000_000).toFixed(1)}M`
    : n >= 1_000
      ? `${Math.round(n / 1_000)}k`
      : String(n);

/** In a line: the total, how much of it was re-reading, and what each call re-read on average. */
export function tokenLine(use: TokenUse): string | null {
  const total = totalTokens(use);
  if (total === 0) return null;
  const parts = [`${count(total)} tokens`];
  if (use.cacheRead > 0) {
    parts.push(`${Math.round((use.cacheRead / total) * 100)}% re-read`);
    if (use.calls > 0) parts.push(`${count(Math.round(use.cacheRead / use.calls))} per call`);
  }
  parts.push(`${count(use.output)} written`);
  return parts.join(' · ');
}
