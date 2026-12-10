import {
  pgTable,
  bigint,
  integer,
  varchar,
  timestamp,
  uniqueIndex,
  check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { auditColumns } from '@hodor/core/schema/postgres';
import { user } from '../user/user.table.js';

/**
 * An install, which may or may not belong to anybody yet.
 *
 * The ordinary path is that a device exists BEFORE a person does: an app is
 * installed, it registers for push, and someone signs up days later — or
 * never. A device table that required an owner could not record that at all,
 * so the push token either went unstored until signup (losing every
 * pre-signup notification) or was hung off a placeholder account.
 *
 * Exactly one owner: `person_id` once claimed, `anonymous_id` before then,
 * enforced by a check constraint rather than by convention. Both null is an
 * unreachable row; both set is two answers to "whose is this", and the one
 * the code happened to read first would win.
 *
 * Claiming at signup sets the person and clears the anonymous id — it does
 * not keep both, because the anonymous id is exactly the thing that should
 * stop identifying anyone once a person is attached to it.
 */
export const device = pgTable(
  'device',
  {
    id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
    /** Set once the install is claimed. `integer` to match `user.id`. */
    person_id: integer('person_id').references(() => user.id, { onDelete: 'cascade' }),
    /**
     * The install's own id before anyone claims it — generated on the device,
     * not here, because it has to survive the app being reopened before it
     * has ever talked to this server.
     */
    anonymousId: varchar('anonymous_id', { length: 64 }),
    /** 'ios' | 'android' | 'web' — the app's vocabulary, not this block's. */
    platform: varchar('platform', { length: 32 }).notNull(),
    /** Null when the install has not granted push, or has revoked it. */
    pushToken: varchar('push_token', { length: 512 }),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    ...auditColumns({ user: () => user.id }),
  },
  (table) => [
    // Exactly one owner. A database check rather than a service rule: the
    // service is not the only thing that will ever write this table.
    check('device_one_owner', sql`(${table.person_id} is null) <> (${table.anonymousId} is null)`),
    uniqueIndex('device_anonymous_idx').on(table.anonymousId),
    // A person's devices, which is how a push fan-out reads it.
    uniqueIndex('device_person_token_idx').on(table.person_id, table.pushToken),
  ],
);

export type DeviceRow = typeof device.$inferSelect;
export type DeviceInsert = typeof device.$inferInsert;
