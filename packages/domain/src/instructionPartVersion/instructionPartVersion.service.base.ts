// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { instructionPartVersionRepository as repo } from './instructionPartVersion.repository.js';
import type { InstructionPartVersionCreate, InstructionPartVersionUpdate, InstructionPartVersionQuery } from '@app/shared/instructionPartVersion/instructionPartVersion.schemas.js';

export const instructionPartVersionServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: InstructionPartVersionQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: InstructionPartVersionCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('instructionPartVersion.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: InstructionPartVersionUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('instructionPartVersion.removed', { id, actor: actor.id });
    return removed;
  },
};
