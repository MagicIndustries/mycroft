// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { environmentService as service } from './environment.service.js';
import type { EnvironmentCreate, EnvironmentUpdate, EnvironmentQuery } from '@app/shared/environment/environment.schemas.js';

export const environmentControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: EnvironmentQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: EnvironmentCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: EnvironmentUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
