import { pgTable, bigint, integer, text } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { threadBrief } from '../threadBrief/threadBrief.table.js';
import { threadEntry } from '../threadEntry/threadEntry.table.js';
import { user } from '../user/user.table.js';

export const briefAmendment = pgTable('brief_amendment', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  brief_id: integer('brief_id')
    .notNull()
    .references(() => threadBrief.id, { onDelete: 'restrict' }),
  text: text('text').notNull(),
  entry_id: integer('entry_id').references(() => threadEntry.id, { onDelete: 'restrict' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type BriefAmendmentRow = typeof briefAmendment.$inferSelect;
export type BriefAmendmentInsert = typeof briefAmendment.$inferInsert;
