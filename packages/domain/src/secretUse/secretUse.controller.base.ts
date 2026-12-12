// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { secretUseService as service } from './secretUse.service.js';
import type { SecretUseCreate, SecretUseUpdate, SecretUseQuery } from '@app/shared/secretUse/secretUse.schemas.js';

export const secretUseControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: SecretUseQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: SecretUseCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: SecretUseUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
