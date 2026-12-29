import type { Actor } from '@hodor/core';
import { busMessageRepository as repo } from './busMessage.repository.js';
import { busMessageServiceBase as base } from './busMessage.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const busMessageService = {
  ...base,
  // -- custom domain methods below --
  findQueuedFor: (toSessionId: number) => repo.findQueuedFor(toSessionId),
  findWaitingFor: (toSessionId: number) => repo.findWaitingFor(toSessionId),
  findQueuedForSessions: (sessionIds: number[]) => repo.findQueuedForSessions(sessionIds),
  findOfKindFrom: (sessionIds: number[], kind: Parameters<typeof repo.findOfKindFrom>[1]) =>
    repo.findOfKindFrom(sessionIds, kind),
  findSentBy: (sessionIds: number[]) => repo.findSentBy(sessionIds),
  findUnreadToMycroft: () => repo.findUnreadToMycroft(),

  /** Mark exactly these messages delivered — the ones that were actually handed over. */
  async markDelivered(ids: number[], actor: Actor) {
    const deliveredAt = new Date();
    for (const id of ids) await repo.update(id, { status: 'delivered', deliveredAt }, actor);
  },

  findLatestForSession: (sessionId: number, limit: number) =>
    repo.findLatestForSession(sessionId, limit),
};
