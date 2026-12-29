import { and, asc, desc, eq, gte, inArray } from 'drizzle-orm';
import { db } from '#db';
import { deployment, type DeploymentRow } from './deployment.table.js';
import { deploymentRepositoryBase as base } from './deployment.repository.base.js';

// Owned forever — hodor never touches this file. THE ONLY WRITE PATH for the
// deployment table; override base methods by redefining them (base.method() delegates).

export const deploymentRepository = {
  ...base,
  // -- custom queries below --
  /** Deployments that are not over: waiting for a yes, waiting to start, or running. */
  findOpen: (): Promise<DeploymentRow[]> =>
    db
      .select()
      .from(deployment)
      .where(inArray(deployment.state, ['held', 'queued', 'running']))
      .orderBy(asc(deployment.id)),
  /** Finished since a time, newest first: what the operations strip still shows. */
  findFinishedSince: (since: Date): Promise<DeploymentRow[]> =>
    db
      .select()
      .from(deployment)
      .where(and(inArray(deployment.state, ['done', 'failed']), gte(deployment.finishedAt, since)))
      .orderBy(desc(deployment.id)),
  findForThread: (threadId: number): Promise<DeploymentRow[]> =>
    db
      .select()
      .from(deployment)
      .where(eq(deployment.thread_id, threadId))
      .orderBy(asc(deployment.id)),
};
