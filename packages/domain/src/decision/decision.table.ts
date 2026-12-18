import { pgTable, bigint, integer, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { project } from '../project/project.table.js';
import { projectFolder } from '../projectFolder/projectFolder.table.js';
import { thread } from '../thread/thread.table.js';
import { user } from '../user/user.table.js';
import type {
  DecisionKind,
  DecisionReview,
  DecisionScope,
} from '@app/shared/decision/decision.constants.js';

export const decision = pgTable('decision', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  project_id: integer('project_id').references(() => project.id, { onDelete: 'restrict' }),
  title: text('title').notNull(),
  kind: varchar('kind', { length: 255 }).$type<DecisionKind>().notNull(),
  context: text('context'),
  decision: text('decision').notNull(),
  consequences: text('consequences'),
  source: text('source'),
  fromSession_id: integer('from_session_id').references(() => agentSession.id, {
    onDelete: 'restrict',
  }),
  review: varchar('review', { length: 255 }).$type<DecisionReview>().notNull(),
  reviewNote: text('review_note'),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true, mode: 'date' }),
  // How far it applies, and how far the session that recorded it thought it
  // should. It is held to the narrower until the operator widens it.
  scope: varchar('scope', { length: 255 }).$type<DecisionScope>().notNull().default('project'),
  scopeAsked: varchar('scope_asked', { length: 255 }).$type<DecisionScope>(),
  // Where it was made: the thread, and the repo that thread was working in
  // when it was working in exactly one.
  thread_id: integer('thread_id').references(() => thread.id, { onDelete: 'restrict' }),
  folder_id: integer('folder_id').references(() => projectFolder.id, { onDelete: 'restrict' }),
  // Set when it was not made here but collected from a file that already
  // held it (a repo's CLAUDE.md, a decision record, a notes file); `source`
  // then says which file.
  collectedAt: timestamp('collected_at', { withTimezone: true, mode: 'date' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type DecisionRow = typeof decision.$inferSelect;
export type DecisionInsert = typeof decision.$inferInsert;
