// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { parkedItemService as service } from './parkedItem.service.js';
import type { ParkedItemCreate, ParkedItemUpdate, ParkedItemQuery } from '@app/shared/parkedItem/parkedItem.schemas.js';

export const parkedItemControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: ParkedItemQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: ParkedItemCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: ParkedItemUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
