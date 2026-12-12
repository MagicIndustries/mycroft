// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { secretUseRepository as repo } from './secretUse.repository.js';
import type { SecretUseCreate, SecretUseUpdate, SecretUseQuery } from '@app/shared/secretUse/secretUse.schemas.js';

export const secretUseServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: SecretUseQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: SecretUseCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('secretUse.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: SecretUseUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('secretUse.removed', { id, actor: actor.id });
    return removed;
  },
};
