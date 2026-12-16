import { orchestratorActionRepository as repo } from './orchestratorAction.repository.js';
import { orchestratorActionServiceBase as base } from './orchestratorAction.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const orchestratorActionService = {
  ...base,
  // -- custom domain methods below --
  findLatestForOwnThread: (ownThreadId: number, limit: number) =>
    repo.findLatestForOwnThread(ownThreadId, limit),
  countByThread: (ownThreadIds: number[]) => repo.countByThread(ownThreadIds),
};
