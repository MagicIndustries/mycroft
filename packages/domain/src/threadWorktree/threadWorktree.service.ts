import { threadWorktreeRepository as repo } from './threadWorktree.repository.js';
import { threadWorktreeServiceBase as base } from './threadWorktree.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const threadWorktreeService = {
  ...base,
  // -- custom domain methods below --
  findUnlanded: () => repo.findUnlanded(),
  findLanded: () => repo.findLanded(),
  findLandedInFolder: (folderId: number) => repo.findLandedInFolder(folderId),
  findForThread: (threadId: number) => repo.findForThread(threadId),
  findInFolder: (threadId: number, folderId: number) => repo.findInFolder(threadId, folderId),
};
