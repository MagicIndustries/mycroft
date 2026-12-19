import { pgTable, bigint, integer, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
import { organisation } from '../organisation/organisation.table.js';
import { user } from '../user/user.table.js';
import type {
  AccountKind,
  AccountProvider,
  AccountUsage,
} from '@app/shared/account/account.constants.js';

export const account = pgTable('account', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  name: text('name').notNull(),
  provider: varchar('provider', { length: 255 }).$type<AccountProvider>().notNull(),
  kind: varchar('kind', { length: 255 }).$type<AccountKind>().notNull(),
  plan: text('plan'),
  configDir: text('config_dir'),
  usage: varchar('usage', { length: 255 }).$type<AccountUsage>().notNull(),
  notes: text('notes'),
  // Whose it is: the company it is paid by.
  organisation_id: integer('organisation_id').references(() => organisation.id, {
    onDelete: 'restrict',
  }),
  // What it is signed in as: an email address. For a Claude Code login this is
  // how a session's account is told from another's.
  login: text('login'),
  // A spending budget, for an account that has one, and what the figure counts.
  budgetAmount: integer('budget_amount'),
  budgetUnit: text('budget_unit'),
  // The share of any of its windows, in per cent, past which bulk work is sent
  // to another model when one is preferred for the task; null never moves it.
  // What is left above this is for Mycroft's own calls and the operator's work.
  spillAt: integer('spill_at'),
  // Set when a session on this account was stopped by its usage limit: until
  // this moment the account is treated as past its spill point, whatever the
  // last reading said. Null when no limit has been hit, or it has passed.
  limitedUntil: timestamp('limited_until', { withTimezone: true, mode: 'date' }),
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type AccountRow = typeof account.$inferSelect;
export type AccountInsert = typeof account.$inferInsert;
