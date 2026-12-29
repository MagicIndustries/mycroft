import { asc, eq } from 'drizzle-orm';
import { db } from '#db';
import { projectAreaRepositoryBase as base } from './projectArea.repository.base.js';
import { projectArea, type ProjectAreaRow } from './projectArea.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// projectArea table; override base methods by redefining them (base.method() delegates).

export const projectAreaRepository = {
  ...base,
  // -- custom queries below --
  /** Every area, in the order they were made. */
  findAll: (): Promise<ProjectAreaRow[]> =>
    db.select().from(projectArea).orderBy(asc(projectArea.id)),
  /** A project's areas, in the order they were made. */
  findForProject: (projectId: number): Promise<ProjectAreaRow[]> =>
    db
      .select()
      .from(projectArea)
      .where(eq(projectArea.project_id, projectId))
      .orderBy(asc(projectArea.id)),
};
