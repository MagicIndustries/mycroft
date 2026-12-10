import type { Actor } from '@hodor/core';
import { sessionReadRepository as repo } from './sessionRead.repository.js';
import { sessionReadServiceBase as base } from './sessionRead.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const sessionReadService = {
  ...base,
  // -- custom domain methods below --
  findForUser: (userId: number) => repo.findForUser(userId),

  /** Note that a person is looking at a session now. Returns when they last looked, or null. */
  async mark(sessionId: number, actor: Actor): Promise<Date | null> {
    const existing = await repo.findOne({ session_id: sessionId, user_id: actor.id });
    const now = new Date();
    if (!existing) {
      await base.create({ session_id: sessionId, user_id: actor.id, seenAt: now }, actor);
      return null;
    }
    await base.update(existing.id, { seenAt: now }, actor);
    return existing.seenAt;
  },
};
