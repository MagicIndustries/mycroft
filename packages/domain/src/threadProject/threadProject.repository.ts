import { asc, eq, inArray } from 'drizzle-orm';
import { db } from '#db';
import { threadProjectRepositoryBase as base } from './threadProject.repository.base.js';
import { threadProject, type ThreadProjectRow } from './threadProject.table.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// threadProject table; override base methods by redefining them (base.method() delegates).

export const threadProjectRepository = {
  ...base,
  // -- custom queries below --
  findForThreads(threadIds: number[]): Promise<ThreadProjectRow[]> {
    if (threadIds.length === 0) return Promise.resolve([]);
    return db
      .select()
      .from(threadProject)
      .where(inArray(threadProject.thread_id, threadIds))
      .orderBy(asc(threadProject.id));
  },
  findForThread(threadId: number): Promise<ThreadProjectRow[]> {
    return db
      .select()
      .from(threadProject)
      .where(eq(threadProject.thread_id, threadId))
      .orderBy(asc(threadProject.id));
  },
};
