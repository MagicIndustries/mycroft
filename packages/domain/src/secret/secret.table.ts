import { pgTable, bigint, integer, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { project } from '../project/project.table.js';
import { organisation } from '../organisation/organisation.table.js';
import { service } from '../service/service.table.js';
import { environment } from '../environment/environment.table.js';
import { user } from '../user/user.table.js';
import type { SecretLevel } from '@app/shared/secret/secret.constants.js';

export const secret = pgTable('secret', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  name: text('name').notNull().unique(),
  level: varchar('level', { length: 255 }).$type<SecretLevel>().notNull(),
  organisation_id: integer('organisation_id').references(() => organisation.id, {
    onDelete: 'restrict',
  }),
  service_id: integer('service_id')
    .notNull()
    .references(() => service.id, { onDelete: 'restrict' }),
  // The one environment it works against; empty means any.
  environment_id: integer('environment_id').references(() => environment.id, {
    onDelete: 'restrict',
  }),
  project_id: integer('project_id').references(() => project.id, { onDelete: 'restrict' }),
  description: text('description'),
  provider: text('provider').notNull(),
  ref: text('ref').notNull(),
  rotatedAt: timestamp('rotated_at', { withTimezone: true, mode: 'date' }),
  // When its value was given up: the record stays for the usage log, the value is gone.
  retiredAt: timestamp('retired_at', { withTimezone: true, mode: 'date' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type SecretRow = typeof secret.$inferSelect;
export type SecretInsert = typeof secret.$inferInsert;
