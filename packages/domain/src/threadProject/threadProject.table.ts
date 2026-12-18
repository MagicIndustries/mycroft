import { pgTable, bigint, integer, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { project } from '../project/project.table.js';
import { thread } from '../thread/thread.table.js';
import { user } from '../user/user.table.js';
import type { ThreadProjectHow } from '@app/shared/threadProject/threadProject.constants.js';

export const threadProject = pgTable('thread_project', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  thread_id: integer('thread_id')
    .notNull()
    .references(() => thread.id, { onDelete: 'restrict' }),
  project_id: integer('project_id')
    .notNull()
    .references(() => project.id, { onDelete: 'restrict' }),
  how: varchar('how', { length: 255 }).$type<ThreadProjectHow>().notNull(),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type ThreadProjectRow = typeof threadProject.$inferSelect;
export type ThreadProjectInsert = typeof threadProject.$inferInsert;
