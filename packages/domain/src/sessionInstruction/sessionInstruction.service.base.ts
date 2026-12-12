// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { sessionInstructionRepository as repo } from './sessionInstruction.repository.js';
import type { SessionInstructionCreate, SessionInstructionUpdate, SessionInstructionQuery } from '@app/shared/sessionInstruction/sessionInstruction.schemas.js';

export const sessionInstructionServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: SessionInstructionQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: SessionInstructionCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('sessionInstruction.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: SessionInstructionUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('sessionInstruction.removed', { id, actor: actor.id });
    return removed;
  },
};
