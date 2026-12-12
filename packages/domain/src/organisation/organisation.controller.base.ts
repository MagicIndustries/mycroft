// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { organisationService as service } from './organisation.service.js';
import type { OrganisationCreate, OrganisationUpdate, OrganisationQuery } from '@app/shared/organisation/organisation.schemas.js';

export const organisationControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: OrganisationQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: OrganisationCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: OrganisationUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
