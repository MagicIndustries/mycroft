import { planStepRepository as repo } from './planStep.repository.js';
import { planStepServiceBase as base } from './planStep.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const planStepService = {
  ...base,
  // -- custom domain methods below --
  findForPlan: (planId: number) => repo.findForPlan(planId),
  findByThread: (threadId: number) => repo.findByThread(threadId),
};
