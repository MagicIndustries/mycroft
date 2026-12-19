import { pgTable, bigint, text, varchar } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';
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
  // -- domain columns here --
  ...auditColumns({ user: () => user.id }),
});

export type AccountRow = typeof account.$inferSelect;
export type AccountInsert = typeof account.$inferInsert;
