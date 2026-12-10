// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { projectFolderService as service } from './projectFolder.service.js';
import type { ProjectFolderCreate, ProjectFolderUpdate, ProjectFolderQuery } from '@app/shared/projectFolder/projectFolder.schemas.js';

export const projectFolderControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: ProjectFolderQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: ProjectFolderCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: ProjectFolderUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
