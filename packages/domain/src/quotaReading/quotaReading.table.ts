import { pgTable, bigint, integer, timestamp, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { account } from '../account/account.table.js';
import { agentSession } from '../agentSession/agentSession.table.js';
import { user } from '../user/user.table.js';
import type { QuotaReadingPeriod } from '@app/shared/quotaReading/quotaReading.constants.js';

export const quotaReading = pgTable('quota_reading', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  account_id: integer('account_id')
    .notNull()
    .references(() => account.id, { onDelete: 'restrict' }),
  period: varchar('period', { length: 255 }).$type<QuotaReadingPeriod>().notNull(),
  usedPercent: integer('used_percent').notNull(),
  resetsAt: timestamp('resets_at', { withTimezone: true, mode: 'date' }),
  session_id: integer('session_id').references(() => agentSession.id, { onDelete: 'restrict' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type QuotaReadingRow = typeof quotaReading.$inferSelect;
export type QuotaReadingInsert = typeof quotaReading.$inferInsert;
