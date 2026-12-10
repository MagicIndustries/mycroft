// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { and, eq, gt, lt } from 'drizzle-orm';
import { assertActor, type Actor } from '@hodor/core';
import { db } from '#db';
import { session, type SessionRow, type SessionInsert } from './session.table.js';

// THE ONLY WRITE PATH for the session table (audit stamped here, as everywhere).

export const sessionRepositoryBase = {
  // ---- reads ----
  async findValidByTokenHash(tokenHash: string, now: Date): Promise<SessionRow | undefined> {
    const rows = await db
      .select()
      .from(session)
      .where(and(eq(session.tokenHash, tokenHash), gt(session.expiresAt, now)))
      .limit(1);
    return rows[0];
  },

  // ---- writes: acting user mandatory ----
  async create(data: Omit<SessionInsert, 'auditUser_id'>, actor: Actor): Promise<SessionRow> {
    assertActor(actor);
    const result = await db
      .insert(session)
      .values({ ...data, auditUser_id: actor.id })
      .returning();
    const rows = await db.select().from(session).where(eq(session.id, result[0]!.id)).limit(1);
    return rows[0]!;
  },
  async removeByTokenHash(tokenHash: string): Promise<boolean> {
    await db.delete(session).where(eq(session.tokenHash, tokenHash));
    return true;
  },
  /** Every session dies at once — the password-reset hammer. */
  async removeAllForUser(user_id: number): Promise<void> {
    await db.delete(session).where(eq(session.user_id, user_id));
  },
  /** Housekeeping: expired rows are dead weight (scripts/sweep-auth.ts). */
  async removeExpired(now: Date): Promise<number> {
    const result = await db.delete(session).where(lt(session.expiresAt, now));
    return result.rowCount ?? 0;
  },
};
