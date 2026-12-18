import { pgTable, bigint, integer, text, timestamp } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { projectFolder } from '../projectFolder/projectFolder.table.js';
import { thread } from '../thread/thread.table.js';
import { user } from '../user/user.table.js';

export const threadWorktree = pgTable('thread_worktree', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  thread_id: integer('thread_id')
    .notNull()
    .references(() => thread.id, { onDelete: 'restrict' }),
  folder_id: integer('folder_id')
    .notNull()
    .references(() => projectFolder.id, { onDelete: 'restrict' }),
  name: text('name').notNull(),
  tree: text('tree').notNull(),
  branch: text('branch').notNull(),
  // The commit the thread's branch started from.
  baseSha: text('base_sha').notNull(),
  // The branch's tip, and the repo's default branch's tip, when last looked at.
  headSha: text('head_sha'),
  mainSha: text('main_sha'),
  // Files that would conflict if the branch were merged with the default
  // branch as last seen, one to a line; null when it merges cleanly.
  conflicts: text('conflicts'),
  // Other threads whose branches would conflict with this one, as
  // `<thread id>:<file>,<file>` lines; null when there are none.
  clashes: text('clashes'),
  // When the branch's work was found on the default branch, and that branch's tip then.
  landedAt: timestamp('landed_at', { withTimezone: true, mode: 'date' }),
  landedSha: text('landed_sha'),
  // News its session has not been given because it was asleep; handed over
  // with the next prompt.
  untold: text('untold'),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type ThreadWorktreeRow = typeof threadWorktree.$inferSelect;
export type ThreadWorktreeInsert = typeof threadWorktree.$inferInsert;
