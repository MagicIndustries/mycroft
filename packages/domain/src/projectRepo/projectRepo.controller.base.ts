// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { projectRepoService as service } from './projectRepo.service.js';
import type { ProjectRepoCreate, ProjectRepoUpdate, ProjectRepoQuery } from '@app/shared/projectRepo/projectRepo.schemas.js';

export const projectRepoControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: ProjectRepoQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: ProjectRepoCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: ProjectRepoUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
