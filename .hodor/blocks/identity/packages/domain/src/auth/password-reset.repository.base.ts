// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, eq, gt, isNotNull, isNull, lt, or } from 'drizzle-orm';
import { assertActor, type Actor } from '@hodor/core';
import { db } from '#db';
import { passwordReset, type PasswordResetRow } from './password-reset.table.js';

// THE ONLY WRITE PATH for the passwordReset table.

export const passwordResetRepositoryBase = {
  // ---- reads ----
  async findValidByTokenHash(tokenHash: string, now: Date): Promise<PasswordResetRow | undefined> {
    const rows = await db
      .select()
      .from(passwordReset)
      .where(
        and(
          eq(passwordReset.tokenHash, tokenHash),
          gt(passwordReset.expiresAt, now),
          isNull(passwordReset.usedAt),
        ),
      )
      .limit(1);
    return rows[0];
  },

  // ---- writes: acting user mandatory ----
  async create(user_id: number, tokenHash: string, expiresAt: Date, actor: Actor): Promise<void> {
    assertActor(actor);
    await db
      .insert(passwordReset)
      .values({ user_id, tokenHash, expiresAt, auditUser_id: actor.id });
  },
  async markUsed(id: number, actor: Actor): Promise<void> {
    assertActor(actor);
    await db
      .update(passwordReset)
      .set({ usedAt: new Date(), auditUser_id: actor.id })
      .where(eq(passwordReset.id, id));
  },

  /** Housekeeping: expired and used tokens alike (scripts/sweep-auth.ts). */
  async removeSpent(now: Date): Promise<number> {
    const result = await db
      .delete(passwordReset)
      .where(or(lt(passwordReset.expiresAt, now), isNotNull(passwordReset.usedAt)));
    return result.rowCount ?? 0;
  },
};
