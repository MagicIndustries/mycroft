// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { termRepository as repo } from './term.repository.js';
import type { TermCreate, TermUpdate, TermQuery } from '@app/shared/term/term.schemas.js';

export const termServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: TermQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: TermCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('term.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: TermUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('term.removed', { id, actor: actor.id });
    return removed;
  },
};
