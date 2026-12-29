import type { DeliveryStage } from '@app/shared/delivery/delivery.constants.js';
import { deliveryRepository as repo } from './delivery.repository.js';
import { deliveryServiceBase as base } from './delivery.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).
// The done gate itself is threads/delivery.service.ts.

export const deliveryService = {
  ...base,
  // -- custom domain methods below --
  findForThread: (threadId: number) => repo.findForThread(threadId),
  findForThreads: (threadIds: number[]) => repo.findForThreads(threadIds),
  findForBranch: (threadId: number, branch: string, tree: string) =>
    repo.findForBranch(threadId, branch, tree),
  findAtStages: (stages: readonly DeliveryStage[]) => repo.findAtStages(stages),
};
