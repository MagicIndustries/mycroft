import { asc } from 'drizzle-orm';
import { db } from '#db';
import { organisation, type OrganisationRow } from './organisation.table.js';
import { organisationRepositoryBase as base } from './organisation.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// organisation table; override base methods by redefining them (base.method() delegates).

export const organisationRepository = {
  ...base,
  // -- custom queries below --
  findAll: (): Promise<OrganisationRow[]> =>
    db.select().from(organisation).orderBy(asc(organisation.name)),
};
