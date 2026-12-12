// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { connectionService as service } from './connection.service.js';
import type { ConnectionCreate, ConnectionUpdate, ConnectionQuery } from '@app/shared/connection/connection.schemas.js';

export const connectionControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: ConnectionQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: ConnectionCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: ConnectionUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
