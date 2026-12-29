import {
  type AnyPgColumn,
  pgTable,
  bigint,
  boolean,
  integer,
  text,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { project } from '../project/project.table.js';
import { user } from '../user/user.table.js';
import type {
  ThreadKind,
  ThreadOrigin,
  ThreadOwner,
  ThreadPurpose,
  ThreadRelation,
  ThreadSplitBy,
} from '@app/shared/thread/thread.constants.js';

export const thread = pgTable('thread', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  title: text('title').notNull(),
  titledByOperator: boolean('titled_by_operator').notNull().default(false),
  project_id: integer('project_id').references(() => project.id, { onDelete: 'restrict' }),
  standing: boolean('standing').notNull().default(false),
  summary: text('summary'),
  lastActivityAt: timestamp('last_activity_at', { withTimezone: true, mode: 'date' }).notNull(),
  closedAt: timestamp('closed_at', { withTimezone: true, mode: 'date' }),
  // A thread that split out of another: which one, how it stands to it, the
  // words that caused the split, and who made it. All null for a thread that
  // was started on its own.
  parent_id: integer('parent_id').references((): AnyPgColumn => thread.id, {
    onDelete: 'restrict',
  }),
  relation: varchar('relation', { length: 255 }).$type<ThreadRelation>(),
  splitFrom: text('split_from'),
  splitBy: varchar('split_by', { length: 255 }).$type<ThreadSplitBy>(),
  // Whether its result, when it finishes, wakes the session of the thread that
  // waits on it. Only when that session said it will carry on the work with
  // the result. Otherwise the result is shown to the operator in that thread
  // and kept for its session's next turn, which costs nothing until then.
  resultWakes: boolean('result_wakes').notNull().default(false),
  // The model its sessions are started on, by its name in the catalogue; null
  // leaves it to the default.
  model: text('model'),
  owner: varchar('owner', { length: 255 }).$type<ThreadOwner>().notNull().default('operator'),
  // Where it sits among the threads the operator pinned to the top of the
  // list, lowest first; null for a thread that is not pinned.
  pinOrder: integer('pin_order'),
  // When one of its sessions last stopped working, and when the operator last
  // looked at it. Stopped later than looked at, it has finished unseen: the
  // list marks it until it is opened, whichever console was open at the time.
  stoppedAt: timestamp('stopped_at', { withTimezone: true, mode: 'date' }),
  seenAt: timestamp('seen_at', { withTimezone: true, mode: 'date' }),
  // Where it came from, and the session that split it out when one did. Null
  // for a thread from before this was recorded.
  origin: varchar('origin', { length: 255 }).$type<ThreadOrigin>(),
  // No foreign key: the session table refers to this one.
  origin_session_id: integer('origin_session_id'),
  // What its work is for; the sessions started for it carry the same.
  purpose: varchar('purpose', { length: 255 }).$type<ThreadPurpose>(),
  // What kind of thing it is; and for a helper, the id its session knows it by.
  kind: varchar('kind', { length: 255 }).$type<ThreadKind>().notNull().default('work'),
  helperKey: text('helper_key'),
  // Something Mycroft wants the operator to look at in this thread, in its
  // own words, when no session is asking: the thread needs them until they
  // answer in it or close it. Null when there is nothing.
  attention: text('attention'),
  // Whether Mycroft's core speaks for this thread (core/core.service.ts): each
  // line the operator types is read by Mycroft itself with the thread's record
  // in front of it, never handed to a session as a prompt. Set when the thread
  // is made and never changed, so an older thread keeps the way it was run.
  core: boolean('core').notNull().default(false),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type ThreadRow = typeof thread.$inferSelect;
export type ThreadInsert = typeof thread.$inferInsert;
