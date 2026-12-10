// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, eq, isNull } from 'drizzle-orm';
import { assertActor, type Actor } from '@hodor/core';
import { db } from '#db';
import { device, type DeviceRow } from './device.table.js';

export const deviceRepositoryBase = {
  async findByAnonymousId(anonymousId: string): Promise<DeviceRow | undefined> {
    const rows = await db.select().from(device).where(eq(device.anonymousId, anonymousId)).limit(1);
    return rows[0];
  },

  /** Every device a person can be pushed on. */
  async findForPerson(person_id: number): Promise<DeviceRow[]> {
    return db.select().from(device).where(eq(device.person_id, person_id));
  },

  /**
   * Record an install, or update what it told us.
   *
   * Upserts on the anonymous id, because an app that reopens re-registers
   * with the same one: a second row would mean a second push for every
   * notification, which is the failure users actually report.
   */
  async register(
    input: { anonymousId: string; platform: string; pushToken?: string | null },
    actor: Actor,
  ): Promise<DeviceRow> {
    assertActor(actor);
    const rows = await db
      .insert(device)
      .values({
        anonymousId: input.anonymousId,
        platform: input.platform,
        pushToken: input.pushToken ?? null,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .onConflictDoUpdate({
        target: device.anonymousId,
        set: {
          platform: input.platform,
          pushToken: input.pushToken ?? null,
          lastSeenAt: new Date(),
          updatedBy: actor.id,
        },
      })
      .returning();
    return rows[0]!;
  },

  /**
   * Attach an unclaimed install to the person who just signed up.
   *
   * Sets the person and CLEARS the anonymous id, in one statement, because
   * the check constraint forbids the intermediate state where both are set —
   * which is the constraint doing its job, not an obstacle to work around.
   *
   * Only ever claims an UNCLAIMED device: re-claiming someone else's install
   * would hand their notifications to a stranger, and an anonymous id is
   * guessable in a way a session is not.
   */
  async claim(
    anonymousId: string,
    person_id: number,
    actor: Actor,
  ): Promise<DeviceRow | undefined> {
    assertActor(actor);
    const rows = await db
      .update(device)
      .set({ person_id, anonymousId: null, lastSeenAt: new Date(), updatedBy: actor.id })
      .where(and(eq(device.anonymousId, anonymousId), isNull(device.person_id)))
      .returning();
    return rows[0];
  },
};
