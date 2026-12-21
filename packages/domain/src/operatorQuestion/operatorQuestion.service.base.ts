// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { operatorQuestionRepository as repo } from './operatorQuestion.repository.js';
import type { OperatorQuestionCreate, OperatorQuestionUpdate, OperatorQuestionQuery } from '@app/shared/operatorQuestion/operatorQuestion.schemas.js';

export const operatorQuestionServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: OperatorQuestionQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: OperatorQuestionCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('operatorQuestion.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: OperatorQuestionUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('operatorQuestion.removed', { id, actor: actor.id });
    return removed;
  },
};
