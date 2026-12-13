import { asc } from 'drizzle-orm';
import { db } from '#db';
import { deployTarget, type DeployTargetRow } from './deployTarget.table.js';
import { deployTargetRepositoryBase as base } from './deployTarget.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// deployTarget table; override base methods by redefining them (base.method() delegates).

export const deployTargetRepository = {
  ...base,
  // -- custom queries below --
  findAll: (): Promise<DeployTargetRow[]> =>
    db.select().from(deployTarget).orderBy(asc(deployTarget.name)),
};
