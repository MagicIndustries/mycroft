import { pgTable, bigint, integer, text } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { project } from '../project/project.table.js';
import { user } from '../user/user.table.js';

export const repo = pgTable('repo', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  name: text('name').notNull(),
  project_id: integer('project_id')
    .notNull()
    .references(() => project.id, { onDelete: 'restrict' }),
  remoteUrl: text('remote_url'),
  defaultBranch: text('default_branch'),
  notes: text('notes'),
  // Other words the operator uses for it, separated by commas ("core", "the
  // hub"). A prompt that uses one is about this repo.
  aliases: text('aliases'),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type RepoRow = typeof repo.$inferSelect;
export type RepoInsert = typeof repo.$inferInsert;
