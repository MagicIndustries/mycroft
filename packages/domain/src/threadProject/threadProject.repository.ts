import { asc, eq } from 'drizzle-orm';
import { db } from '#db';
import { threadProjectRepositoryBase as base } from './threadProject.repository.base.js';
import { threadProject, type ThreadProjectRow } from './threadProject.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// threadProject table; override base methods by redefining them (base.method() delegates).

export const threadProjectRepository = {
  ...base,
  // -- custom queries below --
  findForThread(threadId: number): Promise<ThreadProjectRow[]> {
    return db
      .select()
      .from(threadProject)
      .where(eq(threadProject.thread_id, threadId))
      .orderBy(asc(threadProject.id));
  },
};
