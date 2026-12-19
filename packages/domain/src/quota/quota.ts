import type { QuotaReadingPeriod } from '@app/shared/quotaReading/quotaReading.constants.js';

// Reading how much of an account's limits is used out of what Claude Code
// hands its status line. Pure, so it can be tested without a session.

export interface Reading {
  period: QuotaReadingPeriod;
  usedPercent: number;
  resetsAt: Date | null;
}

const PERIODS: QuotaReadingPeriod[] = ['five_hour', 'seven_day'];

/** The windows a status line input reports; a window it leaves out is not guessed. */
export function readRateLimits(body: Record<string, unknown>): Reading[] {
  const limits = body['rate_limits'];
  if (typeof limits !== 'object' || limits === null) return [];
  const out: Reading[] = [];
  for (const period of PERIODS) {
    const window = (limits as Record<string, unknown>)[period];
    if (typeof window !== 'object' || window === null) continue;
    const used = (window as Record<string, unknown>)['used_percentage'];
    const resets = (window as Record<string, unknown>)['resets_at'];
    if (typeof used !== 'number' || !Number.isFinite(used)) continue;
    out.push({
      period,
      usedPercent: Math.round(used),
      // Claude Code gives the reset as seconds since 1970.
      resetsAt: typeof resets === 'number' && resets > 0 ? new Date(resets * 1000) : null,
    });
  }
  return out;
}

/** Whether a reading says anything the last one kept for that window did not. */
export const isNews = (
  last: { usedPercent: number; resetsAt: Date | null } | undefined,
  next: Reading,
): boolean =>
  !last ||
  last.usedPercent !== next.usedPercent ||
  (last.resetsAt?.getTime() ?? 0) !== (next.resetsAt?.getTime() ?? 0);

/**
 * Whether a session's StopFailure hook says it was stopped by a usage limit.
 * Claude Code documents the event and its `rate_limit` matcher but not which
 * field carries the word, so every text field at the top of the input is
 * looked at. NOT SEEN LIVE: no limit has been hit while this was watching.
 */
export function isRateLimit(body: Record<string, unknown>): boolean {
  return Object.entries(body).some(
    ([key, value]) =>
      key !== 'hook_event_name' &&
      key !== 'transcript_path' &&
      typeof value === 'string' &&
      /\brate[_ ]limit\b/i.test(value),
  );
}

// The length of the shorter of the two subscription windows, which is what a
// stopped session waits out when nothing says when its window starts again.
const FIVE_HOURS_MS = 5 * 60 * 60 * 1000;

/**
 * Until when an account whose limit was just hit is treated as full: the next
 * time one of its windows starts again, by the latest readings; five hours
 * from now when no reading says.
 */
export function limitedUntil(resets: (Date | null)[], now: Date): Date {
  const ahead = resets
    .filter((at): at is Date => at !== null && at > now)
    .sort((a, b) => a.getTime() - b.getTime());
  return ahead[0] ?? new Date(now.getTime() + FIVE_HOURS_MS);
}
