// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { secretGrantRepository as repo } from './secretGrant.repository.js';
import type { SecretGrantCreate, SecretGrantUpdate, SecretGrantQuery } from '@app/shared/secretGrant/secretGrant.schemas.js';

export const secretGrantServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: SecretGrantQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: SecretGrantCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('secretGrant.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: SecretGrantUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('secretGrant.removed', { id, actor: actor.id });
    return removed;
  },
};
