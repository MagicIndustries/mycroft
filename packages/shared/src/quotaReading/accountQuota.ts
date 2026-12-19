import { z } from 'zod';
import { ACCOUNT_PROVIDER } from '../account/account.constants.js';
import { QUOTA_READING_PERIOD } from './quotaReading.constants.js';

/** An account and how much of its limits is used, by the latest reading of each window. */
export const AccountQuotaSchema = z.object({
  account_id: z.number().int(),
  name: z.string(),
  provider: z.enum(ACCOUNT_PROVIDER),
  plan: z.string().nullable(),
  /** Empty when nothing has been read for the account yet. */
  windows: z.array(
    z.object({
      period: z.enum(QUOTA_READING_PERIOD),
      usedPercent: z.number().int(),
      /** When the window starts again; null when the source did not say. */
      resetsAt: z.coerce.date().nullable(),
      readAt: z.coerce.date(),
    }),
  ),
});
export type AccountQuota = z.infer<typeof AccountQuotaSchema>;

const PERIOD_WORDS: Record<(typeof QUOTA_READING_PERIOD)[number], string> = {
  five_hour: '5h',
  seven_day: 'week',
};

/** An account's use in a line: "5h 19% · week 31%"; null when nothing has been read. */
export function quotaLine(quota: AccountQuota, now: Date): string | null {
  // A window that has started again since it was read is no longer that full.
  const live = quota.windows.filter((w) => w.resetsAt === null || w.resetsAt > now);
  if (live.length === 0) return null;
  return live.map((w) => `${PERIOD_WORDS[w.period]} ${w.usedPercent}%`).join(' · ');
}
