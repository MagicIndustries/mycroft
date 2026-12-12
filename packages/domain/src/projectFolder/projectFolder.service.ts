import { projectFolderRepository as repo } from './projectFolder.repository.js';
import { projectFolderServiceBase as base } from './projectFolder.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const projectFolderService = {
  ...base,
  // -- custom domain methods below --
  findForProject: (projectId: number) => repo.findForProject(projectId),
  findAll: () => repo.findAll(),

  /** The folder a path is in or under: the deepest one, when folders nest. */
  async findContaining(path: string) {
    const holding = (await repo.findAll()).filter(
      (f) => path === f.path || path.startsWith(f.path.endsWith('/') ? f.path : `${f.path}/`),
    );
    holding.sort((a, b) => b.path.length - a.path.length);
    return holding[0];
  },
};
