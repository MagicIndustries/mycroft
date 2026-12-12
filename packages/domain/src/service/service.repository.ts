import { asc } from 'drizzle-orm';
import { db } from '#db';
import { service, type ServiceRow } from './service.table.js';
import { serviceRepositoryBase as base } from './service.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// service table; override base methods by redefining them (base.method() delegates).

export const serviceRepository = {
  ...base,
  // -- custom queries below --
  findAll: (): Promise<ServiceRow[]> => db.select().from(service).orderBy(asc(service.name)),
};
