import { pgTable, bigint, integer, text, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { project } from '../project/project.table.js';
import { repo } from '../repo/repo.table.js';
import { user } from '../user/user.table.js';
import type {
  ProjectAreaSource,
  ProjectAreaStatus,
  ProjectAreaWhat,
} from '@app/shared/projectArea/projectArea.constants.js';

export const projectArea = pgTable('project_area', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  project_id: integer('project_id')
    .notNull()
    .references(() => project.id, { onDelete: 'restrict' }),
  repo_id: integer('repo_id')
    .notNull()
    .references(() => repo.id, { onDelete: 'restrict' }),
  path: text('path').notNull(),
  what: varchar('what', { length: 255 }).$type<ProjectAreaWhat>().notNull(),
  source: varchar('source', { length: 255 }).$type<ProjectAreaSource>().notNull(),
  status: varchar('status', { length: 255 }).$type<ProjectAreaStatus>().notNull(),
  note: text('note'),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type ProjectAreaRow = typeof projectArea.$inferSelect;
export type ProjectAreaInsert = typeof projectArea.$inferInsert;
