// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { resultPacketRepository as repo } from './resultPacket.repository.js';
import type { ResultPacketCreate, ResultPacketUpdate, ResultPacketQuery } from '@app/shared/resultPacket/resultPacket.schemas.js';

export const resultPacketServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: ResultPacketQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: ResultPacketCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('resultPacket.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: ResultPacketUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('resultPacket.removed', { id, actor: actor.id });
    return removed;
  },
};
