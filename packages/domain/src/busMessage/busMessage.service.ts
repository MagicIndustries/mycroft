import type { Actor } from '@hodor/core';
import { busMessageRepository as repo } from './busMessage.repository.js';
import { busMessageServiceBase as base } from './busMessage.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const busMessageService = {
  ...base,
  // -- custom domain methods below --
  findQueuedFor: (toSessionId: number) => repo.findQueuedFor(toSessionId),

  /** Mark exactly these messages delivered — the ones that were actually handed over. */
  async markDelivered(ids: number[], actor: Actor) {
    const deliveredAt = new Date();
    for (const id of ids) await repo.update(id, { status: 'delivered', deliveredAt }, actor);
  },

  /** A session changed id (Claude Code does this on resume): its waiting mail follows it. */
  moveQueued: (fromSessionId: number, toSessionId: number, actor: Actor) =>
    repo.updateMany(
      { toSession_id: fromSessionId, status: 'queued' },
      { toSession_id: toSessionId },
      actor,
    ),
};
