import { ownCallRepository as repo } from './ownCall.repository.js';
import { ownCallServiceBase as base } from './ownCall.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const ownCallService = {
  ...base,
  // -- custom domain methods below --
  useByThread: (threadIds: number[]) => repo.useByThread(threadIds),
};
