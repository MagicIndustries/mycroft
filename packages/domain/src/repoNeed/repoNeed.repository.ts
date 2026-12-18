import { asc, eq } from 'drizzle-orm';
import { db } from '#db';
import { repoNeedRepositoryBase as base } from './repoNeed.repository.base.js';
import { repoNeed, type RepoNeedRow } from './repoNeed.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// repoNeed table; override base methods by redefining them (base.method() delegates).

export const repoNeedRepository = {
  ...base,
  // -- custom queries below --
  findForRepo(repoId: number): Promise<RepoNeedRow[]> {
    return db.select().from(repoNeed).where(eq(repoNeed.repo_id, repoId)).orderBy(asc(repoNeed.id));
  },
};
