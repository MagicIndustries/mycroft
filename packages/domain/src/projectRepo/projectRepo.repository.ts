import { asc } from 'drizzle-orm';
import { db } from '#db';
import { projectRepoRepositoryBase as base } from './projectRepo.repository.base.js';
import { projectRepo, type ProjectRepoRow } from './projectRepo.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// projectRepo table; override base methods by redefining them (base.method() delegates).

export const projectRepoRepository = {
  ...base,
  // -- custom queries below --
  findAll(): Promise<ProjectRepoRow[]> {
    return db.select().from(projectRepo).orderBy(asc(projectRepo.id));
  },
};
