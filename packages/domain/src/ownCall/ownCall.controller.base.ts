// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { ownCallService as service } from './ownCall.service.js';
import type { OwnCallCreate, OwnCallUpdate, OwnCallQuery } from '@app/shared/ownCall/ownCall.schemas.js';

export const ownCallControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: OwnCallQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: OwnCallCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: OwnCallUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
