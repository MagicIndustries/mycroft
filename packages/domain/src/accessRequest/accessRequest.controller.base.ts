// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { accessRequestService as service } from './accessRequest.service.js';
import type { AccessRequestCreate, AccessRequestUpdate, AccessRequestQuery } from '@app/shared/accessRequest/accessRequest.schemas.js';

export const accessRequestControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: AccessRequestQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: AccessRequestCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: AccessRequestUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
