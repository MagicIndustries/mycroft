import { eq } from 'drizzle-orm';
import { db } from '#db';
import { repoRef, type RepoRefRow } from './repoRef.table.js';
import { repoRefRepositoryBase as base } from './repoRef.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// repoRef table; override base methods by redefining them (base.method() delegates).

export const repoRefRepository = {
  ...base,
  // -- custom queries below --
  /** The refs last seen on one folder's remote. */
  findForFolder: (folder_id: number): Promise<RepoRefRow[]> =>
    db.select().from(repoRef).where(eq(repoRef.folder_id, folder_id)),
};
