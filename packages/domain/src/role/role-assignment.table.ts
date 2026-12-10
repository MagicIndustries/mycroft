import { pgTable, bigint, integer, timestamp, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { auditColumns } from '@hodor/core/schema/postgres';
import { user } from '../user/user.table.js';
import { role } from './role.table.js';

/**
 * Who holds which role, and when they held it.
 *
 * Replaces `user.role_id`. A single role column forces a super-role or a
 * second account the moment someone is both a moderator and an author — and
 * it can only ever answer "what is true now". Closing a range instead of
 * deleting a row makes "who was an admin last March" a query rather than an
 * archaeology exercise.
 *
 * Grants are POSITIVE ONLY. An actor holding two roles gets the union of
 * their permissions, because nothing in this model denies anything — there is
 * no precedence rule to get wrong, which is the main reason multiple roles
 * are safe to allow at all.
 *
 * The keys are `integer`, not `bigint`, because `user.id` and `role.id` are
 * still `serial` — a foreign key has to match the width of what it points at.
 * Moving the identity block's own keys is a separate and much larger
 * migration; burying it in an auth change would be the wrong way to review
 * either.
 */
export const roleAssignment = pgTable(
  'role_assignment',
  {
    id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
    user_id: integer('user_id')
      .notNull()
      // A deleted user's assignments describe nobody.
      .references(() => user.id, { onDelete: 'cascade' }),
    role_id: integer('role_id')
      .notNull()
      // RESTRICT, emphatically not cascade: deleting a role someone holds
      // must fail rather than silently removing their access — and a closed
      // assignment is history, which a cascade would erase.
      .references(() => role.id, { onDelete: 'restrict' }),
    /** When this grant took effect. Defaults to now: the common case is now. */
    validFrom: timestamp('valid_from', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    /**
     * When it stopped, or null while it still holds.
     *
     * Revoking CLOSES a range; it never deletes the row. The deletion would
     * take the only evidence that the grant ever existed, which is exactly
     * what someone asking "who could do this in March" needs.
     */
    validTo: timestamp('valid_to', { withTimezone: true, mode: 'date' }),
    ...auditColumns({ user: () => user.id }),
  },
  (table) => [
    // The actor-resolution read: one user's assignments, filtered by window.
    index('role_assignment_user_idx').on(table.user_id, table.validTo),
    // One OPEN assignment per (user, role). A closed one may repeat — a role
    // held, revoked and granted again is three facts, not a conflict — so the
    // index is partial, on the open ones only.
    uniqueIndex('role_assignment_open_idx')
      .on(table.user_id, table.role_id)
      .where(sql`${table.validTo} is null`),
  ],
);

export type RoleAssignmentRow = typeof roleAssignment.$inferSelect;
export type RoleAssignmentInsert = typeof roleAssignment.$inferInsert;
