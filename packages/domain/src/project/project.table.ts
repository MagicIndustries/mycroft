import { pgTable, bigint, boolean, text } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { user } from '../user/user.table.js';

export const project = pgTable('project', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  // Whose work it is, in the owner's words ("emagineer", "Magic Industries").
  // It marks the line between company work and personal work.
  organisation: text('organisation'),
  // When set, this project's sessions are given their rules by Mycroft at
  // start, assembled from instruction parts. Off while the rules still live in
  // the repo's own files, so a session is not given them twice.
  assemblesInstructions: boolean('assembles_instructions').notNull().default(false),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type ProjectRow = typeof project.$inferSelect;
export type ProjectInsert = typeof project.$inferInsert;
