import { asc, eq } from 'drizzle-orm';
import { db } from '#db';
import { projectFolderRepositoryBase as base } from './projectFolder.repository.base.js';
import { projectFolder, type ProjectFolderRow } from './projectFolder.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// projectFolder table; override base methods by redefining them (base.method() delegates).

export const projectFolderRepository = {
  ...base,
  // -- custom queries below --
  /** A project's folders, first added first. */
  findForProject(projectId: number): Promise<ProjectFolderRow[]> {
    return db
      .select()
      .from(projectFolder)
      .where(eq(projectFolder.project_id, projectId))
      .orderBy(asc(projectFolder.id));
  },
  findAll(): Promise<ProjectFolderRow[]> {
    return db.select().from(projectFolder).orderBy(asc(projectFolder.id));
  },
};
