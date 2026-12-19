import { nodeLoadRepository as repo } from './nodeLoad.repository.js';
import { nodeLoadServiceBase as base } from './nodeLoad.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const nodeLoadService = {
  ...base,
  // -- custom domain methods below --
  findLatest: () => repo.findLatest(),
};
