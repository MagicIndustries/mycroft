// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { nodeLoadService as service } from './nodeLoad.service.js';
import type { NodeLoadCreate, NodeLoadUpdate, NodeLoadQuery } from '@app/shared/nodeLoad/nodeLoad.schemas.js';

export const nodeLoadControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: NodeLoadQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: NodeLoadCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: NodeLoadUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
