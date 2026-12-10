import { pgTable, integer, varchar, primaryKey } from 'drizzle-orm/pg-core';
import { audit } from '@hodor/core/schema/postgres';
import { user } from '../user/user.table.js';

// Which declared (role, capability) pairs have already been applied at boot.
//
// Keyed by role NAME rather than id, on purpose: a declared role that does
// not exist is created, and if someone later deletes it, recreating the row
// under a new id must NOT resurrect the grant. The name is what the grants
// file names, so the name is what "already done" is about.
export const capabilityGrant = pgTable(
  'capability_grant',
  {
    role_name: varchar('role_name', { length: 100 }).notNull(),
    capability: varchar('capability', { length: 100 }).notNull(),
    ...audit,
    // The stamp is a reference to who wrote the row: a key, `restrict`, so a
    // user who wrote rows cannot vanish from under them (identity-keyed-audit/03).
    auditUser_id: integer('auditUser_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
  },
  (table) => [primaryKey({ columns: [table.role_name, table.capability] })],
);

export type CapabilityGrantRow = typeof capabilityGrant.$inferSelect;
export type CapabilityGrantInsert = typeof capabilityGrant.$inferInsert;
