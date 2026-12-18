import { asc, eq } from 'drizzle-orm';
import { db } from '#db';
import { repoRepositoryBase as base } from './repo.repository.base.js';
import { repo, type RepoRow } from './repo.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// repo table; override base methods by redefining them (base.method() delegates).

export const repoRepository = {
  ...base,
  // -- custom queries below --
  findAll(): Promise<RepoRow[]> {
    return db.select().from(repo).orderBy(asc(repo.id));
  },
  findForProject(projectId: number): Promise<RepoRow[]> {
    return db.select().from(repo).where(eq(repo.project_id, projectId)).orderBy(asc(repo.id));
  },
};
