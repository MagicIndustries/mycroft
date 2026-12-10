import { routeDecisionServiceBase as base } from './routeDecision.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const routeDecisionService = {
  ...base,
  // -- custom domain methods below --
};
