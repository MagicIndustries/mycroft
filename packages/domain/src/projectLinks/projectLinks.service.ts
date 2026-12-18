import type { Actor } from '@hodor/core';
import type { ThreadProjectHow } from '@app/shared/threadProject/threadProject.constants.js';
import { projectService } from '../project/project.service.js';
import { projectRepoRepository } from '../projectRepo/projectRepo.repository.js';
import { repoRepository } from '../repo/repo.repository.js';
import { threadService } from '../thread/thread.service.js';
import { threadProjectRepository } from '../threadProject/threadProject.repository.js';
import { threadProjectService } from '../threadProject/threadProject.service.js';
import { linksFor } from './match.js';

// Which projects a thread belongs to. A thread may belong to several: the
// repos it works in, the area they are part of, and a body of work with a
// name of its own. Each link records how it was made, so that what code
// worked out, what a model guessed and what the operator said stay apart.

export const projectLinksService = {
  forThread: (threadId: number) => threadProjectRepository.findForThread(threadId),
  forThreads: (threadIds: number[]) => threadProjectRepository.findForThreads(threadIds),

  /**
   * Link a thread to a project, and to the projects that one is part of. A
   * link that exists is left as it was first made.
   */
  async add(threadId: number, projectId: number, how: ThreadProjectHow, actor: Actor) {
    const have = new Set((await this.forThread(threadId)).map((l) => l.project_id));
    const projects = await projectService.findAll();
    let next: number | null = projectId;
    let via = how;
    const seen = new Set<number>();
    while (next !== null && !seen.has(next)) {
      seen.add(next);
      if (!have.has(next))
        await threadProjectService.create(
          { thread_id: threadId, project_id: next, how: via },
          actor,
        );
      next = projects.find((p) => p.id === next)?.parent_id ?? null;
      via = 'parent';
    }
  },

  /**
   * Work out a new thread's projects from its first words, by the records
   * alone, and file it under the one the rules settle on when it has none.
   * Gives the repos the words name.
   */
  async fromPrompt(threadId: number, text: string, actor: Actor) {
    const [repos, projects, members] = await Promise.all([
      repoRepository.findAll(),
      projectService.findAll(),
      projectRepoRepository.findAll(),
    ]);
    const found = linksFor(text, repos, projects, members);
    for (const link of found.links) await this.add(threadId, link.project_id, link.how, actor);
    if (found.primary !== null) {
      const thread = await threadService.findById(threadId);
      if (thread && thread.project_id === null)
        await threadService.update(threadId, { project_id: found.primary }, actor);
    }
    return repos.filter((r) => found.repos.includes(r.id));
  },

  /** A thread that split out of another belongs to what that one belongs to, bar its repos. */
  async inherit(childId: number, parentId: number, actor: Actor) {
    const kinds = new Map((await projectService.findAll()).map((p) => [p.id, p.kind]));
    for (const link of await this.forThread(parentId))
      if (kinds.get(link.project_id) !== 'repo')
        await this.add(childId, link.project_id, 'parent', actor);
  },

  /** The repos a thread is linked to through their own projects, by name. */
  async reposOf(threadId: number): Promise<string[]> {
    const linked = new Set((await this.forThread(threadId)).map((l) => l.project_id));
    const kinds = new Map((await projectService.findAll()).map((p) => [p.id, p.kind]));
    return (await repoRepository.findAll())
      .filter((r) => linked.has(r.project_id) && kinds.get(r.project_id) === 'repo')
      .map((r) => r.name);
  },
};
