import { pgTable, bigint, integer, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { instructionPart } from '../instructionPart/instructionPart.table.js';
import { user } from '../user/user.table.js';
import type { SessionInstructionHow } from '@app/shared/sessionInstruction/sessionInstruction.constants.js';

export const sessionInstruction = pgTable('session_instruction', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  session_id: integer('session_id')
    .notNull()
    .references(() => agentSession.id, { onDelete: 'restrict' }),
  part_id: integer('part_id')
    .notNull()
    .references(() => instructionPart.id, { onDelete: 'restrict' }),
  version: integer('version').notNull(),
  how: varchar('how', { length: 255 }).$type<SessionInstructionHow>().notNull(),
  // -- domain columns here --
  ...auditColumns({ tier: 'append-only', user: () => user.id }),
});

export type SessionInstructionRow = typeof sessionInstruction.$inferSelect;
export type SessionInstructionInsert = typeof sessionInstruction.$inferInsert;
