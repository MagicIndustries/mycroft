import { pgTable, bigint, boolean, integer, text } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { repo } from '../repo/repo.table.js';
import { user } from '../user/user.table.js';

export const repoNeed = pgTable('repo_need', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  repo_id: integer('repo_id')
    .notNull()
    .references(() => repo.id, { onDelete: 'restrict' }),
  tool: text('tool').notNull(),
  version: text('version'),
  why: text('why').notNull(),
  optional: boolean('optional').notNull().default(false),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type RepoNeedRow = typeof repoNeed.$inferSelect;
export type RepoNeedInsert = typeof repoNeed.$inferInsert;
