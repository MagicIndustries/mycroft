import { riskRuleRepository as repo } from './riskRule.repository.js';
import { riskRuleServiceBase as base } from './riskRule.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const riskRuleService = {
  ...base,
  // -- custom domain methods below --
  findAll: () => repo.findAll(),
};
