import { asc } from 'drizzle-orm';
import { db } from '#db';
import { secret, type SecretRow } from './secret.table.js';
import { secretRepositoryBase as base } from './secret.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// secret table; override base methods by redefining them (base.method() delegates).

export const secretRepository = {
  ...base,
  // -- custom queries below --
  /** Every secret, by name. */
  findAll(): Promise<SecretRow[]> {
    return db.select().from(secret).orderBy(asc(secret.name));
  },
};
