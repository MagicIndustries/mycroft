import { pgTable, bigint, integer, text } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { machine } from '../machine/machine.table.js';
import { project } from '../project/project.table.js';
import { user } from '../user/user.table.js';

export const projectFolder = pgTable('project_folder', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  project_id: integer('project_id')
    .notNull()
    .references(() => project.id, { onDelete: 'restrict' }),
  path: text('path').notNull(),
  label: text('label'),
  machine_id: integer('machine_id').references(() => machine.id, { onDelete: 'restrict' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type ProjectFolderRow = typeof projectFolder.$inferSelect;
export type ProjectFolderInsert = typeof projectFolder.$inferInsert;
