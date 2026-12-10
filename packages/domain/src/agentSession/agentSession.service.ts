import { agentSessionRepository as repo } from './agentSession.repository.js';
import { agentSessionServiceBase as base } from './agentSession.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const agentSessionService = {
  ...base,
  // -- custom domain methods below --
  findLive: () => repo.findLive(),

  /** Resolve what a sender typed — an external id, an id prefix, or a title — to a live session. */
  async resolveLive(ref: string) {
    const live = await repo.findLive();
    return (
      live.find((s) => s.externalId === ref) ??
      live.find((s) => s.title === ref) ??
      live.find((s) => ref.length >= 8 && s.externalId.startsWith(ref))
    );
  },
};
