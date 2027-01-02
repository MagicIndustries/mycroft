import { and, eq, gt, inArray, isNull, or } from 'drizzle-orm';
import { db } from '#db';
import { secretGrant, type SecretGrantRow } from './secretGrant.table.js';
import { secretGrantRepositoryBase as base } from './secretGrant.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// secretGrant table; override base methods by redefining them (base.method() delegates).

export const secretGrantRepository = {
  ...base,
  // -- custom queries below --
  /** The grant that lets a session use a secret at this moment, if there is one. */
  async findLive(
    secret_id: number,
    session_id: number,
    now: Date,
  ): Promise<SecretGrantRow | undefined> {
    const rows = await db
      .select()
      .from(secretGrant)
      .where(
        and(
          eq(secretGrant.secret_id, secret_id),
          eq(secretGrant.session_id, session_id),
          isNull(secretGrant.revokedAt),
          or(isNull(secretGrant.expiresAt), gt(secretGrant.expiresAt, now)),
        ),
      )
      .limit(1);
    return rows[0];
  },

  /** A grant for a secret that any of these sessions holds at this moment, if there is one. */
  async findLiveAmong(
    secret_id: number,
    session_ids: number[],
    now: Date,
  ): Promise<SecretGrantRow | undefined> {
    if (session_ids.length === 0) return undefined;
    const rows = await db
      .select()
      .from(secretGrant)
      .where(
        and(
          eq(secretGrant.secret_id, secret_id),
          inArray(secretGrant.session_id, session_ids),
          isNull(secretGrant.revokedAt),
          or(isNull(secretGrant.expiresAt), gt(secretGrant.expiresAt, now)),
        ),
      )
      .limit(1);
    return rows[0];
  },
};
