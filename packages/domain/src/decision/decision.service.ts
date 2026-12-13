import { decisionRepository as repo } from './decision.repository.js';
import { decisionServiceBase as base } from './decision.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const decisionService = {
  ...base,
  // -- custom domain methods below --
  findAll: () => repo.findAll(),
};
