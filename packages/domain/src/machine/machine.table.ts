import { pgTable, bigint, jsonb, text, timestamp } from 'drizzle-orm/pg-core';
import { auditColumns } from '@hodor/core/schema/postgres';

export const machine = pgTable('machine', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  name: text('name').notNull(),
  hostname: text('hostname').notNull(),
  // What kind of machine it is, as Node names it: darwin-arm64, linux-x64.
  platform: text('platform'),
  // Where a repo is cloned to when a project is put on this machine.
  reposRoot: text('repos_root'),
  // The tools found on it when it was last looked at, by tool name: a version,
  // true when present without one, or null when absent.
  tools: jsonb('tools').$type<Record<string, string | true | null>>(),
  surveyedAt: timestamp('surveyed_at', { withTimezone: true }),
  // -- domain columns here --
  ...auditColumns(),
});

export type MachineRow = typeof machine.$inferSelect;
export type MachineInsert = typeof machine.$inferInsert;
