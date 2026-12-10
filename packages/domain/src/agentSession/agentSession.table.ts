import { pgTable, bigint, boolean, integer, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { machine } from '../machine/machine.table.js';
import { project } from '../project/project.table.js';
import { user } from '../user/user.table.js';
import type {
  AgentSessionKind,
  AgentSessionLaunch,
  AgentSessionState,
} from '@app/shared/agentSession/agentSession.constants.js';

export const agentSession = pgTable('agent_session', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  externalId: text('external_id').notNull(),
  title: text('title').notNull(),
  cwd: text('cwd').notNull(),
  kind: varchar('kind', { length: 255 }).$type<AgentSessionKind>().notNull(),
  launch: varchar('launch', { length: 255 }).$type<AgentSessionLaunch>().notNull(),
  state: varchar('state', { length: 255 }).$type<AgentSessionState>().notNull(),
  machine_id: integer('machine_id').references(() => machine.id, { onDelete: 'restrict' }),
  lastMessage: text('last_message'),
  awaitingReply: boolean('awaiting_reply').notNull().default(false),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true, mode: 'date' }),
  // What the session is, as its owner tracks it. Set once, when it starts or is
  // first seen, and changed only by a person: never re-derived from the folder,
  // branch or worktree it happens to be in.
  project_id: integer('project_id').references(() => project.id, { onDelete: 'restrict' }),
  task: text('task'),
  model: text('model'),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type AgentSessionRow = typeof agentSession.$inferSelect;
export type AgentSessionInsert = typeof agentSession.$inferInsert;
