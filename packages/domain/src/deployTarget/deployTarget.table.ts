import { pgTable, bigint, integer, jsonb, text, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { environment } from '../environment/environment.table.js';
import { instructionPart } from '../instructionPart/instructionPart.table.js';
import { project } from '../project/project.table.js';
import { user } from '../user/user.table.js';
import type { DeployTargetAdapter } from '@app/shared/deployTarget/deployTarget.constants.js';

export const deployTarget = pgTable('deploy_target', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  name: text('name').notNull().unique(),
  project_id: integer('project_id')
    .notNull()
    .references(() => project.id, { onDelete: 'restrict' }),
  environment_id: integer('environment_id')
    .notNull()
    .references(() => environment.id, { onDelete: 'restrict' }),
  adapter: varchar('adapter', { length: 255 }).$type<DeployTargetAdapter>().notNull(),
  playbook_id: integer('playbook_id').references(() => instructionPart.id, {
    onDelete: 'restrict',
  }),
  settings: jsonb('settings').notNull(),
  notes: text('notes'),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type DeployTargetRow = typeof deployTarget.$inferSelect;
export type DeployTargetInsert = typeof deployTarget.$inferInsert;
