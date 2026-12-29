// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { projectAreaService as service } from './projectArea.service.js';
import type { ProjectAreaCreate, ProjectAreaUpdate, ProjectAreaQuery } from '@app/shared/projectArea/projectArea.schemas.js';

export const projectAreaControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: ProjectAreaQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: ProjectAreaCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: ProjectAreaUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
