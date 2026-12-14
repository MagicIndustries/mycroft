// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { threadEntryService as service } from './threadEntry.service.js';
import type { ThreadEntryCreate, ThreadEntryUpdate, ThreadEntryQuery } from '@app/shared/threadEntry/threadEntry.schemas.js';

export const threadEntryControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: ThreadEntryQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: ThreadEntryCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: ThreadEntryUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
