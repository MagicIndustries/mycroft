// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { secretRepository as repo } from './secret.repository.js';
import type { SecretCreate, SecretUpdate, SecretQuery } from '@app/shared/secret/secret.schemas.js';

export const secretServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: SecretQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: SecretCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('secret.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: SecretUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('secret.removed', { id, actor: actor.id });
    return removed;
  },
};
