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
