import { pgTable, bigint, integer, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { project } from '../project/project.table.js';
import { user } from '../user/user.table.js';
import type { SecretEnvironment, SecretLevel } from '@app/shared/secret/secret.constants.js';

export const secret = pgTable('secret', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  name: text('name').notNull().unique(),
  service: text('service').notNull(),
  level: varchar('level', { length: 255 }).$type<SecretLevel>().notNull(),
  environment: varchar('environment', { length: 255 }).$type<SecretEnvironment>().notNull(),
  organisation: text('organisation'),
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
