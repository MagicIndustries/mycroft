// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { organisationRepository as repo } from './organisation.repository.js';
import type { OrganisationCreate, OrganisationUpdate, OrganisationQuery } from '@app/shared/organisation/organisation.schemas.js';

export const organisationServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: OrganisationQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: OrganisationCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('organisation.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: OrganisationUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('organisation.removed', { id, actor: actor.id });
    return removed;
  },
};
