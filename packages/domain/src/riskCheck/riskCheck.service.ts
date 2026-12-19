import { riskCheckRepository as repo } from './riskCheck.repository.js';
import { riskCheckServiceBase as base } from './riskCheck.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const riskCheckService = {
  ...base,
  // -- custom domain methods below --
  findForRule: (ruleId: number, limit: number) => repo.findForRule(ruleId, limit),
  findAnalyzedLow: (ruleId: number, action: string) => repo.findAnalyzedLow(ruleId, action),
  findForApproval: (approvalId: number) => repo.findForApproval(approvalId),
};
