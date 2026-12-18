import { pgTable, bigint, integer } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { project } from '../project/project.table.js';
import { repo } from '../repo/repo.table.js';
import { user } from '../user/user.table.js';

export const projectRepo = pgTable('project_repo', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  project_id: integer('project_id')
    .notNull()
    .references(() => project.id, { onDelete: 'restrict' }),
  repo_id: integer('repo_id')
    .notNull()
    .references(() => repo.id, { onDelete: 'restrict' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type ProjectRepoRow = typeof projectRepo.$inferSelect;
export type ProjectRepoInsert = typeof projectRepo.$inferInsert;
