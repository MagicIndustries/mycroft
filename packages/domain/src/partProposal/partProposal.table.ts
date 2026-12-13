import { pgTable, bigint, integer, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { instructionPart } from '../instructionPart/instructionPart.table.js';
import { project } from '../project/project.table.js';
import { user } from '../user/user.table.js';
import type {
  PartProposalKind,
  PartProposalState,
} from '@app/shared/partProposal/partProposal.constants.js';

export const partProposal = pgTable('part_proposal', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  part_id: integer('part_id').references(() => instructionPart.id, { onDelete: 'restrict' }),
  name: text('name').notNull(),
  title: text('title').notNull(),
  kind: varchar('kind', { length: 255 }).$type<PartProposalKind>().notNull(),
  // The project a NEW part would belong to; empty makes it one every project may read.
  project_id: integer('project_id').references(() => project.id, { onDelete: 'restrict' }),
  summary: text('summary'),
  body: text('body').notNull(),
  note: text('note').notNull(),
  fromSession_id: integer('from_session_id').references(() => agentSession.id, {
    onDelete: 'restrict',
  }),
  state: varchar('state', { length: 255 }).$type<PartProposalState>().notNull(),
  answer: text('answer'),
  decidedAt: timestamp('decided_at', { withTimezone: true, mode: 'date' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type PartProposalRow = typeof partProposal.$inferSelect;
export type PartProposalInsert = typeof partProposal.$inferInsert;
