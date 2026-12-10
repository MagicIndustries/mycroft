// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';

// Zod is the API's source of truth; the generator keeps this in sync with the
// Drizzle table via the type assertion in user.table.ts.
// passwordHash never crosses the API boundary: create takes a plain password
// (hashed in userService), the entity exposes neither.

export const UserSchemaBase = z.object({
  id: z.number().int(),
  email: z.email(),
  isLocked: z.boolean(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  auditUser_id: z.number().int(),
});

export const UserCreateSchemaBase = UserSchemaBase.omit({
  id: true,
  isLocked: true,
  createdAt: true,
  updatedAt: true,
  auditUser_id: true,
}).extend({
  password: z.string().min(12).max(128),
});

// Password changes go through their own service method, never a plain
// update — and so does the role: assigning roles is its own capability
// (user:assign-role) with its own route, so update cannot escalate.
export const UserUpdateSchemaBase = UserSchemaBase.omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  auditUser_id: true,
}).partial();

/**
 * One role, held or not. A user can hold several, so this says what should be
 * true of ONE of them rather than replacing the set — a "set the roles"
 * payload would make two admins editing at once silently undo each other.
 */
export const UserAssignRoleSchemaBase = z.object({
  role_id: z.number().int(),
  /** True grants it from now; false closes the open assignment. */
  held: z.boolean(),
});

export const UserQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'email', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over email. */
  q: z.string().max(200).optional(),
});
