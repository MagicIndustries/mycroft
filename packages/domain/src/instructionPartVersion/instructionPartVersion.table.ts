import { pgTable, bigint, integer, text } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { instructionPart } from '../instructionPart/instructionPart.table.js';
import { user } from '../user/user.table.js';

export const instructionPartVersion = pgTable('instruction_part_version', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  part_id: integer('part_id')
    .notNull()
    .references(() => instructionPart.id, { onDelete: 'restrict' }),
  version: integer('version').notNull(),
  body: text('body').notNull(),
  note: text('note'),
  // -- domain columns here --
  ...auditColumns({ tier: 'append-only', user: () => user.id }),
});

export type InstructionPartVersionRow = typeof instructionPartVersion.$inferSelect;
export type InstructionPartVersionInsert = typeof instructionPartVersion.$inferInsert;
