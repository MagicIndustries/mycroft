import { projectRepository as repo } from './project.repository.js';
import { projectServiceBase as base } from './project.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const projectService = {
  ...base,
  // -- custom domain methods below --
  findAll: () => repo.findAll(),
};
