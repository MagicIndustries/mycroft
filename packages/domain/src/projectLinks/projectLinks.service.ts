import type { Actor } from '@hodor/core';
import type { ThreadProjectHow } from '@app/shared/threadProject/threadProject.constants.js';
import { projectService } from '../project/project.service.js';
import { projectRepoRepository } from '../projectRepo/projectRepo.repository.js';
import { repoRepository } from '../repo/repo.repository.js';
import { threadService } from '../thread/thread.service.js';
import { threadProjectRepository } from '../threadProject/threadProject.repository.js';
import { threadProjectService } from '../threadProject/threadProject.service.js';
import { termService } from '../term/term.service.js';
import { threadEntryService } from '../threadEntry/threadEntry.service.js';
import { noteOwn } from '../orchestrator/own.js';
import { linksFor, usableTerms } from './match.js';
import { suggestTerms } from './termSuggest.js';

// Which projects a thread belongs to. A thread may belong to several: the
// repos it works in, the area they are part of, and a body of work with a
// name of its own. Each link records how it was made, so that what code
// worked out, what a model guessed and what the operator said stay apart.

// The framework's list ceiling: how many recent threads are looked at for
// words the operator also uses elsewhere.
const ELSEWHERE_LOOKED_AT = 200;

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
    const [repos, projects, members, terms] = await Promise.all([
      repoRepository.findAll(),
      projectService.findAll(),
      projectRepoRepository.findAll(),
      termService.findAll(),
    ]);
    const found = linksFor(
      text,
      repos,
      projects,
      members,
      terms.filter((t) => t.status === 'active'),
    );
    for (const link of found.links) await this.add(threadId, link.project_id, link.how, actor);
    if (found.primary !== null) {
      const thread = await threadService.findById(threadId);
      if (thread && thread.project_id === null)
        await threadService.update(threadId, { project_id: found.primary }, actor);
    }
    return repos.filter((r) => found.repos.includes(r.id));
  },

  /**
   * The operator filed a thread under a project that the words in it did not
   * lead to. (A model's guess at the project is not learned from: only the
   * operator's own filing says where a thread belongs.) Work out which of its
   * words the operator uses for that project, and record them as proposed
   * terms. They do nothing until the operator activates them. Never throws.
   */
  async learn(threadId: number, projectId: number, actor: Actor): Promise<void> {
    try {
      const [repos, projects, members, terms] = await Promise.all([
        repoRepository.findAll(),
        projectService.findAll(),
        projectRepoRepository.findAll(),
        termService.findAll(),
      ]);
      const project = projects.find((p) => p.id === projectId);
      if (!project) return;
      const entries = await threadEntryService.findForThreads([threadId]);
      const prompts = entries.filter((e) => e.kind === 'prompt').map((e) => e.body);
      const typed = prompts.join('\n');
      if (typed.trim() === '') return;
      // The words already lead there: there is nothing to learn.
      const known = linksFor(
        typed,
        repos,
        projects,
        members,
        terms.filter((t) => t.status === 'active'),
      );
      if (known.links.some((l) => l.project_id === projectId)) return;
      const offered = await suggestTerms({
        project: project.name,
        description: project.description,
        prompts,
      });
      if (offered.length === 0) return;
      const split = (list: string | null) => (list ?? '').split(',');
      const taken = [
        ...projects.flatMap((p) => [p.name, ...split(p.aliases)]),
        ...repos.flatMap((r) => [r.name, ...split(r.aliases)]),
        ...terms.filter((t) => t.status !== 'retired').map((t) => t.term),
      ];
      // What was typed in threads filed somewhere else.
      const others = (await threadService.findRecent(ELSEWHERE_LOOKED_AT)).filter(
        (t) => t.id !== threadId && t.project_id !== null && t.project_id !== projectId,
      );
      const elsewhere = (await threadEntryService.findForThreads(others.map((t) => t.id)))
        .filter((e) => e.kind === 'prompt')
        .map((e) => e.body);
      const usable = usableTerms(offered, typed, taken, elsewhere);
      for (const term of usable)
        await termService.create(
          {
            term,
            project_id: projectId,
            status: 'proposed',
            source: 'mycroft',
            note: `You used it in a thread the rules could not place, which was then filed under ${project.name}.`,
            fromThread_id: threadId,
          },
          actor,
        );
      if (usable.length > 0)
        void noteOwn({
          kind: 'other',
          thread_id: threadId,
          summary: `Proposed ${usable.length === 1 ? 'a term' : 'terms'} for ${project.name}: ${usable.map((t) => `"${t}"`).join(', ')}. Nothing uses ${usable.length === 1 ? 'it' : 'them'} until you activate ${usable.length === 1 ? 'it' : 'them'} under Terms.`,
        });
    } catch {
      // Learning a word is never worth failing the work that prompted it.
    }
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
