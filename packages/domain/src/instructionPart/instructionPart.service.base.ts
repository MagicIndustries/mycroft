// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { instructionPartRepository as repo } from './instructionPart.repository.js';
import type { InstructionPartCreate, InstructionPartUpdate, InstructionPartQuery } from '@app/shared/instructionPart/instructionPart.schemas.js';

export const instructionPartServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: InstructionPartQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: InstructionPartCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('instructionPart.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: InstructionPartUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('instructionPart.removed', { id, actor: actor.id });
    return removed;
  },
};
