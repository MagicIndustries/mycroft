import { deploymentRepository as repo } from './deployment.repository.js';
import { deploymentServiceBase as base } from './deployment.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const deploymentService = {
  ...base,
  // -- custom domain methods below --
  findOpen: () => repo.findOpen(),
  findFinishedSince: (since: Date) => repo.findFinishedSince(since),
  findForThread: (threadId: number) => repo.findForThread(threadId),
};
