// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { modelOptionService as service } from './modelOption.service.js';
import type { ModelOptionCreate, ModelOptionUpdate, ModelOptionQuery } from '@app/shared/modelOption/modelOption.schemas.js';

export const modelOptionControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: ModelOptionQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: ModelOptionCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: ModelOptionUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
