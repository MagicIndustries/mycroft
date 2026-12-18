// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { repoService as service } from './repo.service.js';
import type { RepoCreate, RepoUpdate, RepoQuery } from '@app/shared/repo/repo.schemas.js';

export const repoControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: RepoQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: RepoCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: RepoUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
