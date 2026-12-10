import { pgTable, integer, primaryKey } from 'drizzle-orm/pg-core';
import { audit } from '@hodor/core/schema/postgres';
import { user } from '../user/user.table.js';
import { role } from './role.table.js';
import { permission } from './permission.table.js';

export const rolePermission = pgTable(
  'role_permission',
  {
    // A grant is meaningless without either side, and both are cascade for
    // the same reason: removing a role or a permission removes the grants
    // that named it, rather than leaving rows pointing at nothing.
    role_id: integer('role_id')
      .notNull()
      .references(() => role.id, { onDelete: 'cascade' }),
    permission_id: integer('permission_id')
      .notNull()
      .references(() => permission.id, { onDelete: 'cascade' }),
    ...audit,
    // The stamp is a reference to who wrote the row: a key, `restrict`, so a
    // user who wrote rows cannot vanish from under them (identity-keyed-audit/03).
    auditUser_id: integer('auditUser_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
  },
  (table) => [primaryKey({ columns: [table.role_id, table.permission_id] })],
);

export type RolePermissionRow = typeof rolePermission.$inferSelect;
export type RolePermissionInsert = typeof rolePermission.$inferInsert;
