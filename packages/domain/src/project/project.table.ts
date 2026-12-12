import { pgTable, integer, bigint, boolean, text } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { organisation } from '../organisation/organisation.table.js';
import { user } from '../user/user.table.js';

export const project = pgTable('project', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  // Whose work it is (an organisation record).
  // It marks the line between company work and personal work.
  organisation_id: integer('organisation_id').references(() => organisation.id, {
    onDelete: 'restrict',
  }),
  // When set, this project's sessions are given their rules by Mycroft at
  // start, assembled from instruction parts. Off while the rules still live in
  // the repo's own files, so a session is not given them twice.
  assemblesInstructions: boolean('assembles_instructions').notNull().default(false),
  // Work that other projects' sessions ask of this one (see workRequests/).
  // When set, a request waits for the operator's yes before any session is
  // started on it; when clear, it is done on request.
  requestsNeedApproval: boolean('requests_need_approval').notNull().default(true),
  // Whether the operator is told of requests made of this project and of how they end.
  alertsOnRequests: boolean('alerts_on_requests').notNull().default(true),
  // Whether the operator is told when this project's repo gains commits on its
  // main branch or a new tag (see repoChanges/).
  alertsOnChanges: boolean('alerts_on_changes').notNull().default(false),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type ProjectRow = typeof project.$inferSelect;
export type ProjectInsert = typeof project.$inferInsert;
