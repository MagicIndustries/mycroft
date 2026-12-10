// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { busMessageService as service } from './busMessage.service.js';
import type { BusMessageCreate, BusMessageUpdate, BusMessageQuery } from '@app/shared/busMessage/busMessage.schemas.js';

export const busMessageControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: BusMessageQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: BusMessageCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: BusMessageUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
