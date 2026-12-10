import { pgTable, serial, varchar, boolean, text } from 'drizzle-orm/pg-core';
import { audit } from '@hodor/core/schema/postgres';

export const user = pgTable('user', {
  id: serial('id').primaryKey(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  // bcrypt digest, salt embedded (Rails-compatible; legacy argon2 digests still
  // verify) — written only through userService.create/setPassword.
  passwordHash: varchar('passwordHash', { length: 255 }).notNull(),
  // Roles live in `roleAssignment` — one column could hold only one role,
  // and only ever the one that is true NOW. See that table.
  isLocked: boolean('isLocked').notNull().default(false),
  // Per-user surface overlay: names of surfaces this user may enter
  // regardless of role, merged into the actor as '<name>:access'
  // (auth.service.base.ts's actorFromToken/me). Additive over role
  // grants, never subtractive — an app that never populates this column
  // sees no behavior change at all.
  surfaces: text('surfaces').array().notNull().default([]),
  // Who wrote a user row is not a foreign key, unlike every other table's
  // stamps: the first account has no creator to name, so a seed inserts it
  // under a placeholder and re-stamps it with its own id in the same
  // transaction (bootstrapUser, auth.service.base.ts). A key here would refuse
  // that insert. identity-keyed-audit/01.
  ...audit,
});

export type UserRow = typeof user.$inferSelect;
export type UserInsert = typeof user.$inferInsert;
