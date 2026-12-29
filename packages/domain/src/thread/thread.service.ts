import { events } from '#events';
import { threadRepository as repo } from './thread.repository.js';
import { threadServiceBase as base } from './thread.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const threadService = {
  ...base,
  // -- custom domain methods below --
  findRecent: (limit: number) => repo.findRecent(limit),
  findPinned: () => repo.findPinned(),
  findOpenCore: () => repo.findOpenCore(),
  findOwn: (title: string) => repo.findOwn(title),
  findLatestFromMycroft: (title: string) => repo.findLatestFromMycroft(title),
  findChildren: (parentId: number) => repo.findChildren(parentId),
  findHelpersUnder: (parentIds: number[]) => repo.findHelpersUnder(parentIds),
  findHelper: (sessionId: number, key: string) => repo.findHelper(sessionId, key),
  findOpenHelpers: (sessionId: number) => repo.findOpenHelpers(sessionId),
  /** Tell open consoles a thread changed; id 0 is the general line. */
  announce: (id: number) => events.emit('thread.changed', { id }),
};
