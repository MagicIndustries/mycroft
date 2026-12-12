import { pgTable, bigint, integer, text, timestamp } from 'drizzle-orm/pg-core';
import { projectFolder } from '../projectFolder/projectFolder.table.js';

export const repoRef = pgTable('repo_ref', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  folder_id: integer('folder_id')
    .notNull()
    .references(() => projectFolder.id, { onDelete: 'restrict' }),
  ref: text('ref').notNull(),
  sha: text('sha').notNull(),
  // -- domain columns here --
  // hodor-audit: timestamps
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export type RepoRefRow = typeof repoRef.$inferSelect;
export type RepoRefInsert = typeof repoRef.$inferInsert;
