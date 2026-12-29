import { mergeConflictRepository as repo } from './mergeConflict.repository.js';
import { mergeConflictServiceBase as base } from './mergeConflict.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const mergeConflictService = {
  ...base,
  // -- custom domain methods below --
  findOpenInFolder: (folderId: number) => repo.findOpenInFolder(folderId),
  findOpenAgainstMain: () => repo.findOpenAgainstMain(),
  findForThread: (threadId: number) => repo.findForThread(threadId),
  findForThreads: (threadIds: number[]) => repo.findForThreads(threadIds),
  findAll: () => repo.findAll(),
};
