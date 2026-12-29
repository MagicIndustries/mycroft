import { coreTurnRepository as repo } from './coreTurn.repository.js';
import { coreTurnServiceBase as base } from './coreTurn.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const coreTurnService = {
  ...base,
  // -- custom domain methods below --
  latestForThread: (threadId: number, limit: number) => repo.latestForThread(threadId, limit),
  latestSpokenForThread: (threadId: number, limit: number) =>
    repo.latestSpokenForThread(threadId, limit),
  existsForEntry: (entryId: number) => repo.existsForEntry(entryId),
  unpromptedForThread: (threadId: number, limit: number) =>
    repo.unpromptedForThread(threadId, limit),
};
