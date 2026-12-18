// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { threadProjectService as service } from './threadProject.service.js';
import type { ThreadProjectCreate, ThreadProjectUpdate, ThreadProjectQuery } from '@app/shared/threadProject/threadProject.schemas.js';

export const threadProjectControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: ThreadProjectQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: ThreadProjectCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: ThreadProjectUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
