// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { resultPacketService as service } from './resultPacket.service.js';
import type { ResultPacketCreate, ResultPacketUpdate, ResultPacketQuery } from '@app/shared/resultPacket/resultPacket.schemas.js';

export const resultPacketControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: ResultPacketQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: ResultPacketCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: ResultPacketUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
