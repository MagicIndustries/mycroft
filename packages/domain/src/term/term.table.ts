import { pgTable, bigint, integer, text, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { project } from '../project/project.table.js';
import { thread } from '../thread/thread.table.js';
import { user } from '../user/user.table.js';
import type { TermSource, TermStatus } from '@app/shared/term/term.constants.js';

export const term = pgTable('term', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  term: text('term').notNull(),
  project_id: integer('project_id')
    .notNull()
    .references(() => project.id, { onDelete: 'restrict' }),
  status: varchar('status', { length: 255 }).$type<TermStatus>().notNull(),
  source: varchar('source', { length: 255 }).$type<TermSource>().notNull(),
  note: text('note'),
  fromThread_id: integer('from_thread_id').references(() => thread.id, { onDelete: 'restrict' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type TermRow = typeof term.$inferSelect;
export type TermInsert = typeof term.$inferInsert;
