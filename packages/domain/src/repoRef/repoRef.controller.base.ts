// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { repoRefService as service } from './repoRef.service.js';
import type { RepoRefCreate, RepoRefUpdate, RepoRefQuery } from '@app/shared/repoRef/repoRef.schemas.js';

export const repoRefControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: RepoRefQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: RepoRefCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: RepoRefUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
