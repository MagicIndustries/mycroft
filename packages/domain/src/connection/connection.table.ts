import { pgTable, bigint, integer, text, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { project } from '../project/project.table.js';
import { organisation } from '../organisation/organisation.table.js';
import { service } from '../service/service.table.js';
import { user } from '../user/user.table.js';
import type { ConnectionKind } from '@app/shared/connection/connection.constants.js';

export const connection = pgTable('connection', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  name: text('name').notNull().unique(),
  kind: varchar('kind', { length: 255 }).$type<ConnectionKind>().notNull(),
  command: text('command'),
  envVar: text('env_var'),
  organisation_id: integer('organisation_id').references(() => organisation.id, {
    onDelete: 'restrict',
  }),
  service_id: integer('service_id')
    .notNull()
    .references(() => service.id, { onDelete: 'restrict' }),
  project_id: integer('project_id').references(() => project.id, { onDelete: 'restrict' }),
  notes: text('notes'),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type ConnectionRow = typeof connection.$inferSelect;
export type ConnectionInsert = typeof connection.$inferInsert;
