import { pgTable, bigint, integer, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { agentSession } from '../agentSession/agentSession.table.js';
import { decision } from '../decision/decision.table.js';
import { projectFolder } from '../projectFolder/projectFolder.table.js';
import { thread } from '../thread/thread.table.js';
import { threadWorktree } from '../threadWorktree/threadWorktree.table.js';
import { user } from '../user/user.table.js';
import type {
  MergeConflictAgainst,
  MergeConflictKept,
  MergeConflictRuledBy,
  MergeConflictState,
} from '@app/shared/mergeConflict/mergeConflict.constants.js';

// A merge conflict Mycroft found, kept after it is over. `thread_id` is the
// thread whose branch conflicts; `against` says with what. For a conflict with
// the default branch, `otherThread_id` is the thread whose landed work it
// conflicts with, when git shows one. For two unlanded threads it is the other
// of the pair, and the record is held under the lower thread id.
//   files          every file it was seen in, one to a line
//   oursSha        the branch's tip when it was first seen
//   theirsSha      the other side's tip then
//   resolvedAt     when it stopped being open, however it ended
//   resolutionSha  the commit that settled it
//   kept, whatKept, reasoning, reportedBy_id   what the session that resolved it said
//   asked, askedAt what a session asked when both sides could not be kept
//   ruling, rulingReason, ruledBy              who said which side gives way
//   decision_id    its line in the decision log
export const mergeConflict = pgTable('merge_conflict', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  thread_id: integer('thread_id')
    .notNull()
    .references(() => thread.id, { onDelete: 'restrict' }),
  folder_id: integer('folder_id')
    .notNull()
    .references(() => projectFolder.id, { onDelete: 'restrict' }),
  worktree_id: integer('worktree_id')
    .notNull()
    .references(() => threadWorktree.id, { onDelete: 'restrict' }),
  against: varchar('against', { length: 255 }).$type<MergeConflictAgainst>().notNull(),
  otherThread_id: integer('other_thread_id').references(() => thread.id, { onDelete: 'restrict' }),
  branch: text('branch').notNull(),
  files: text('files').notNull(),
  oursSha: text('ours_sha').notNull(),
  theirsSha: text('theirs_sha'),
  state: varchar('state', { length: 255 }).$type<MergeConflictState>().notNull(),
  note: text('note'),
  resolvedAt: timestamp('resolved_at', { withTimezone: true, mode: 'date' }),
  resolutionSha: text('resolution_sha'),
  kept: varchar('kept', { length: 255 }).$type<MergeConflictKept>(),
  whatKept: text('what_kept'),
  reasoning: text('reasoning'),
  reportedBy_id: integer('reported_by_id').references(() => agentSession.id, {
    onDelete: 'restrict',
  }),
  asked: text('asked'),
  askedAt: timestamp('asked_at', { withTimezone: true, mode: 'date' }),
  ruling: text('ruling'),
  rulingReason: text('ruling_reason'),
  ruledBy: varchar('ruled_by', { length: 255 }).$type<MergeConflictRuledBy>(),
  decision_id: integer('decision_id').references(() => decision.id, { onDelete: 'restrict' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type MergeConflictRow = typeof mergeConflict.$inferSelect;
export type MergeConflictInsert = typeof mergeConflict.$inferInsert;
