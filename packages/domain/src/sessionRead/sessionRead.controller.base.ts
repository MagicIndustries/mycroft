// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { sessionReadService as service } from './sessionRead.service.js';
import type { SessionReadCreate, SessionReadUpdate, SessionReadQuery } from '@app/shared/sessionRead/sessionRead.schemas.js';

export const sessionReadControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: SessionReadQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: SessionReadCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: SessionReadUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
