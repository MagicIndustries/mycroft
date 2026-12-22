import type { Actor } from '@hodor/core';
import { sessionReplacementRepository as repo } from './sessionReplacement.repository.js';
import { sessionReplacementServiceBase as base } from './sessionReplacement.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const sessionReplacementService = {
  ...base,
  // -- custom domain methods below --
  findPendingFrom: (fromSessionId: number) => repo.findPendingFrom(fromSessionId),

  /** The fresh session has been heard from: the replacement names it. */
  async arrived(fromSessionId: number, toSessionId: number, actor: Actor): Promise<void> {
    const pending = await repo.findPendingFrom(fromSessionId);
    if (pending) await base.update(pending.id, { toSession_id: toSessionId }, actor);
  },

  /** How much the fresh session's first call read, kept once. */
  async firstCallSeen(toSessionId: number, first: number, actor: Actor): Promise<void> {
    const row = await repo.findOne({ toSession_id: toSessionId });
    if (row && row.firstCallContext === null)
      await base.update(row.id, { firstCallContext: first }, actor);
  },
};
