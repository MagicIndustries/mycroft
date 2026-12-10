// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, eq, gt, isNotNull, isNull, lt, or } from 'drizzle-orm';
import { assertActor, type Actor } from '@hodor/core';
import { db } from '#db';
import { authCode, type AuthCodeRow } from './auth-code.table.js';

// THE ONLY WRITE PATH for the authCode table.

export const authCodeRepositoryBase = {
  // ---- reads ----
  async findValidByCodeHash(codeHash: string, now: Date): Promise<AuthCodeRow | undefined> {
    const rows = await db
      .select()
      .from(authCode)
      .where(
        and(eq(authCode.codeHash, codeHash), gt(authCode.expiresAt, now), isNull(authCode.usedAt)),
      )
      .limit(1);
    return rows[0];
  },

  // ---- writes: acting user mandatory ----
  async create(user_id: number, codeHash: string, expiresAt: Date, actor: Actor): Promise<void> {
    assertActor(actor);
    await db.insert(authCode).values({ user_id, codeHash, expiresAt, auditUser_id: actor.id });
  },
  async markUsed(id: number, actor: Actor): Promise<void> {
    assertActor(actor);
    await db
      .update(authCode)
      .set({ usedAt: new Date(), auditUser_id: actor.id })
      .where(eq(authCode.id, id));
  },

  /** Housekeeping: expired and used codes alike (scripts/sweep-auth.ts). */
  async removeSpent(now: Date): Promise<number> {
    const result = await db
      .delete(authCode)
      .where(or(lt(authCode.expiresAt, now), isNotNull(authCode.usedAt)));
    return result.rowCount ?? 0;
  },
};
