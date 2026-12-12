import { pgTable, bigint, integer, text, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { project } from '../project/project.table.js';
import { user } from '../user/user.table.js';
import type { ConnectionKind } from '@app/shared/connection/connection.constants.js';

export const connection = pgTable('connection', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  name: text('name').notNull().unique(),
  service: text('service').notNull(),
  kind: varchar('kind', { length: 255 }).$type<ConnectionKind>().notNull(),
  command: text('command'),
  envVar: text('env_var'),
  organisation: text('organisation'),
  project_id: integer('project_id').references(() => project.id, { onDelete: 'restrict' }),
  notes: text('notes'),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type ConnectionRow = typeof connection.$inferSelect;
export type ConnectionInsert = typeof connection.$inferInsert;
