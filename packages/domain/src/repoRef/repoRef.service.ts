import { repoRefRepository as repo } from './repoRef.repository.js';
import { repoRefServiceBase as base } from './repoRef.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const repoRefService = {
  ...base,
  // -- custom domain methods below --
  findForFolder: (folder_id: number) => repo.findForFolder(folder_id),
};
