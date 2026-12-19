import { repoRepository as repo } from './repo.repository.js';
import { repoServiceBase as base } from './repo.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const repoService = {
  ...base,
  // -- custom domain methods below --
  findAll: () => repo.findAll(),
};
