import { asc } from 'drizzle-orm';
import { db } from '#db';
import { environment, type EnvironmentRow } from './environment.table.js';
import { environmentRepositoryBase as base } from './environment.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// environment table; override base methods by redefining them (base.method() delegates).

export const environmentRepository = {
  ...base,
  // -- custom queries below --
  findAll: (): Promise<EnvironmentRow[]> =>
    db.select().from(environment).orderBy(asc(environment.rank)),
};
