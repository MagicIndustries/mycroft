// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, eq, inArray } from 'drizzle-orm';
import { assertActor, type Actor } from '@hodor/core';
import { db } from '#db';
import { setting, type SettingRow } from './setting.table.js';

// THE ONLY WRITE PATH for the setting table (audit stamped, as everywhere).
// The upsert targets the (userId, key) unique pair — MySQL's equivalent has
// no conflict target, so the hand-authored .mysql.ts sibling covers that
// dialect (ADR-0001).

export const settingRepositoryBase = {
  // ---- reads ----
  /** App-scope rows plus (when given) the user's overrides. */
  async findForUser(userId?: number): Promise<SettingRow[]> {
    const scopes = userId ? [0, userId] : [0];
    return db.select().from(setting).where(inArray(setting.userId, scopes));
  },

  // ---- writes: acting user mandatory ----
  async upsert(userId: number, key: string, value: unknown, actor: Actor): Promise<void> {
    assertActor(actor);
    await db
      .insert(setting)
      .values({ userId, key, value, auditUser_id: actor.id })
      .onConflictDoUpdate({
        target: [setting.userId, setting.key],
        set: { value, auditUser_id: actor.id },
      });
  },
  async remove(userId: number, key: string): Promise<void> {
    await db.delete(setting).where(and(eq(setting.userId, userId), eq(setting.key, key)));
  },
};
