import { workItemRepository as repo } from './workItem.repository.js';
import { workItemServiceBase as base } from './workItem.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const workItemService = {
  ...base,
  // -- custom domain methods below --
  findForThread: (threadId: number) => repo.findForThread(threadId),
  findForThreads: (threadIds: number[]) => repo.findForThreads(threadIds),
  findForWorkThread: (workThreadId: number) => repo.findForWorkThread(workThreadId),
  findUnfinished: () => repo.findUnfinished(),
};
