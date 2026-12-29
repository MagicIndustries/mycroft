import { threadEntryRepository as repo } from './threadEntry.repository.js';
import { threadEntryServiceBase as base } from './threadEntry.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const threadEntryService = {
  ...base,
  // -- custom domain methods below --
  findForThreads: (ids: number[]) => repo.findForThreads(ids),
  findUnansweredPrompts: (ids: number[]) => repo.findUnansweredPrompts(ids),
  findGeneral: (limit: number) => repo.findGeneral(limit),
  findWaitingForRoom: (words: string) => repo.findWaitingForRoom(words),
  countOpen: () => repo.countOpen(),
  findOpenKept: () => repo.findOpenKept(),
  lastTypedBy: () => repo.lastTypedBy(),
};
