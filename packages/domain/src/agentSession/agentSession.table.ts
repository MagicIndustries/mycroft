import {
  type AnyPgColumn,
  pgTable,
  bigint,
  boolean,
  integer,
  json,
  text,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { account } from '../account/account.table.js';
import { machine } from '../machine/machine.table.js';
import { project } from '../project/project.table.js';
import { thread } from '../thread/thread.table.js';
import { user } from '../user/user.table.js';
import type {
  AgentSessionKind,
  AgentSessionLaunch,
  AgentSessionNeeds,
  AgentSessionState,
  AgentPurpose,
  AgentStartedBy,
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
  // The thread this session is working for, when it was started for one. A
  // thread is the operator's line of thought; the session is one of its workers.
  thread_id: integer('thread_id').references(() => thread.id, { onDelete: 'restrict' }),
  model: text('model'),
  // How it was started to treat permissions; null leaves it to Claude Code's
  // own setting. Kept so a restart puts the session back in the same mode.
  permissionMode: text('permission_mode'),
  // Handover: where the work stands and what it wants from the operator,
  // collated when a turn ends. `note` is the session's own line; `handover`
  // holds the facts gathered without asking a model.
  note: text('note'),
  handover: json('handover'),
  needs: varchar('needs', { length: 255 }).$type<AgentSessionNeeds>().notNull().default('nothing'),
  needsNote: text('needs_note'),
  needsSince: timestamp('needs_since', { withTimezone: true, mode: 'date' }),
  stateSince: timestamp('state_since', { withTimezone: true, mode: 'date' }),
  // Its place on the board. Given once when the session appears and changed
  // only by a person, so a card is always where it was.
  position: integer('position').notNull().default(0),
  archived: boolean('archived').notNull().default(false),
  // What the session itself last reported it was running on: the model, and
  // its effort or reasoning setting where it has one. `model` above is what was
  // asked for; these are what it said it got.
  modelSeen: text('model_seen'),
  effort: text('effort'),
  // Mycroft stopped its process because it had finished and nothing was waiting
  // on it. It reads as ended, and is started again where it left off the next
  // time something is sent to it.
  asleep: boolean('asleep').notNull().default(false),
  // Tokens its model calls have used so far, as the model's provider counts
  // them, and how many calls that was. Read from the session's own record at
  // the end of each turn; all zero for a session that keeps none.
  tokensInput: integer('tokens_input').notNull().default(0),
  tokensCacheWrite: integer('tokens_cache_write').notNull().default(0),
  tokensCacheRead: integer('tokens_cache_read').notNull().default(0),
  tokensOutput: integer('tokens_output').notNull().default(0),
  modelCalls: integer('model_calls').notNull().default(0),
  // What it is for, as whatever started it said; null when nobody has.
  purpose: varchar('purpose', { length: 255 }).$type<AgentPurpose>(),
  // What started it, and the session it sits under when another agent asked
  // for it. Both null for a session from before this was recorded.
  startedBy: varchar('started_by', { length: 255 }).$type<AgentStartedBy>(),
  parent_session_id: integer('parent_session_id').references((): AnyPgColumn => agentSession.id, {
    onDelete: 'restrict',
  }),
  // The account its model calls are made on, once known. No foreign key is
  // declared the other way round: readings point at sessions.
  account_id: integer('account_id').references(() => account.id, { onDelete: 'restrict' }),
  // How much conversation its newest model call read, in tokens: what it
  // would carry into its next call. Read with the token counts. Past the
  // operator's limit, the session is replaced rather than restarted.
  contextTokens: integer('context_tokens').notNull().default(0),
  // The session this one took over from with a handover, when it was started
  // to replace one that had grown too long. Same thread, fresh conversation.
  replaces_session_id: integer('replaces_session_id').references(
    (): AnyPgColumn => agentSession.id,
    { onDelete: 'restrict' },
  ),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type AgentSessionRow = typeof agentSession.$inferSelect;
export type AgentSessionInsert = typeof agentSession.$inferInsert;
