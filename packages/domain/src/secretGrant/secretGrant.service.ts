import type { Actor } from '@hodor/core';
import { secretGrantRepository as repo } from './secretGrant.repository.js';
import { secretGrantServiceBase as base } from './secretGrant.service.base.js';

// Owned forever — hodor never touches this file.
//
// A grant lets one session use one secret, until it expires or is revoked. A
// session holds no secret it was not granted.

export const secretGrantService = {
  ...base,
  // -- custom domain methods below --
  findLive: (secret_id: number, session_id: number, now = new Date()) =>
    repo.findLive(secret_id, session_id, now),
  findLiveAmong: (secret_id: number, session_ids: number[], now = new Date()) =>
    repo.findLiveAmong(secret_id, session_ids, now),

  give(
    input: {
      secret_id: number;
      session_id: number;
      reason?: string | null;
      expiresAt?: Date | null;
    },
    actor: Actor,
  ) {
    return base.create(
      {
        secret_id: input.secret_id,
        session_id: input.session_id,
        reason: input.reason ?? null,
        expiresAt: input.expiresAt ?? null,
        revokedAt: null,
      },
      actor,
    );
  },

  revoke: (id: number, actor: Actor, now = new Date()) =>
    base.update(id, { revokedAt: now }, actor),
};
