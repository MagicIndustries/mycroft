import { pgTable, bigint, integer, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { environment } from '../environment/environment.table.js';
import { project } from '../project/project.table.js';
import { service } from '../service/service.table.js';
import { user } from '../user/user.table.js';
import type {
  InstructionPartKind,
  InstructionPartLayer,
} from '@app/shared/instructionPart/instructionPart.constants.js';

export const instructionPart = pgTable('instruction_part', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  // What sessions and people call it; used once.
  name: text('name').notNull().unique(),
  title: text('title').notNull(),
  kind: varchar('kind', { length: 255 }).$type<InstructionPartKind>().notNull(),
  layer: varchar('layer', { length: 255 }).$type<InstructionPartLayer>().notNull(),
  scope: text('scope'),
  project_id: integer('project_id').references(() => project.id, { onDelete: 'restrict' }),
  // For a playbook: the outside service it is about, and the one environment it is for.
  service_id: integer('service_id').references(() => service.id, { onDelete: 'restrict' }),
  environment_id: integer('environment_id').references(() => environment.id, {
    onDelete: 'restrict',
  }),
  summary: text('summary'),
  body: text('body').notNull(),
  // The number of the text in `body`; every earlier text is kept in instruction_part_version.
  version: integer('version').notNull().default(1),
  source: text('source'),
  retiredAt: timestamp('retired_at', { withTimezone: true, mode: 'date' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type InstructionPartRow = typeof instructionPart.$inferSelect;
export type InstructionPartInsert = typeof instructionPart.$inferInsert;
