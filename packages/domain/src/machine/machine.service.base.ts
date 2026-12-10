// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { machineRepository as repo } from './machine.repository.js';
import type { MachineCreate, MachineUpdate, MachineQuery } from '@app/shared/machine/machine.schemas.js';

export const machineServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: MachineQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: MachineCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('machine.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: MachineUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('machine.removed', { id, actor: actor.id });
    return removed;
  },
};
