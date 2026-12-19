import { desc, inArray } from 'drizzle-orm';
import { db } from '#db';
import { quotaReading, type QuotaReadingRow } from './quotaReading.table.js';
import { quotaReadingRepositoryBase as base } from './quotaReading.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// quotaReading table; override base methods by redefining them (base.method() delegates).

export const quotaReadingRepository = {
  ...base,
  // -- custom queries below --
  /** The newest reading of each window of each of these accounts. */
  findLatest(accountIds: number[]): Promise<QuotaReadingRow[]> {
    if (accountIds.length === 0) return Promise.resolve([]);
    return db
      .selectDistinctOn([quotaReading.account_id, quotaReading.period])
      .from(quotaReading)
      .where(inArray(quotaReading.account_id, accountIds))
      .orderBy(quotaReading.account_id, quotaReading.period, desc(quotaReading.id));
  },
};
