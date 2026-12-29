// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { workItemService as service } from './workItem.service.js';
import type { WorkItemCreate, WorkItemUpdate, WorkItemQuery } from '@app/shared/workItem/workItem.schemas.js';

export const workItemControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: WorkItemQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: WorkItemCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: WorkItemUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
