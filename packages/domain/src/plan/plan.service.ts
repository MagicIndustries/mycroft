import { planRepository as repo } from './plan.repository.js';
import { planServiceBase as base } from './plan.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const planService = {
  ...base,
  // -- custom domain methods below --
  findOpenForThread: (threadId: number) => repo.findOpenForThread(threadId),
  findLatestForThreads: (ids: number[]) => repo.findLatestForThreads(ids),
  findRunning: () => repo.findRunning(),
};
