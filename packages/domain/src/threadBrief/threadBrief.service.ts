import { threadBriefRepository as repo } from './threadBrief.repository.js';
import { threadBriefServiceBase as base } from './threadBrief.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const threadBriefService = {
  ...base,
  // -- custom domain methods below --
  findForThread: (threadId: number) => repo.findForThread(threadId),
};
