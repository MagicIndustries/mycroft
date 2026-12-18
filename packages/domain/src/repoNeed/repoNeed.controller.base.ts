// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { repoNeedService as service } from './repoNeed.service.js';
import type { RepoNeedCreate, RepoNeedUpdate, RepoNeedQuery } from '@app/shared/repoNeed/repoNeed.schemas.js';

export const repoNeedControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: RepoNeedQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: RepoNeedCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: RepoNeedUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
