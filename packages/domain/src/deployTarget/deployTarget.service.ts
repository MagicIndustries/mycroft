import { deployTargetRepository as repo } from './deployTarget.repository.js';
import { deployTargetServiceBase as base } from './deployTarget.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const deployTargetService = {
  ...base,
  // -- custom domain methods below --
  findAll: () => repo.findAll(),
};
