import { threadNudgeRepository as repo } from './threadNudge.repository.js';
import { threadNudgeServiceBase as base } from './threadNudge.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const threadNudgeService = {
  ...base,
  // -- custom domain methods below --
  findPending: (threadIds: number[]) => repo.findPending(threadIds),
  findAnswered: (userId: number, limit: number) => repo.findAnswered(userId, limit),
  findLastSettled: (threadId: number) => repo.findLastSettled(threadId),
};
