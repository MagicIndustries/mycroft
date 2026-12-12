// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { secretGrantService as service } from './secretGrant.service.js';
import type { SecretGrantCreate, SecretGrantUpdate, SecretGrantQuery } from '@app/shared/secretGrant/secretGrant.schemas.js';

export const secretGrantControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: SecretGrantQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: SecretGrantCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: SecretGrantUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
