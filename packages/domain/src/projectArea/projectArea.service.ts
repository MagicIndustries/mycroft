import { projectAreaRepository as repo } from './projectArea.repository.js';
import { projectAreaServiceBase as base } from './projectArea.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const projectAreaService = {
  ...base,
  // -- custom domain methods below --
  findAll: () => repo.findAll(),
  findForProject: (projectId: number) => repo.findForProject(projectId),
};
