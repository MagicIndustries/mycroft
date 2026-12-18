import { projectRepoServiceBase as base } from './projectRepo.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const projectRepoService = {
  ...base,
  // -- custom domain methods below --
};
