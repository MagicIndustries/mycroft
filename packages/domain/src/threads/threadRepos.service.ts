import { basename } from 'node:path';
import { createSystemActor, type Actor } from '@hodor/core';
import { authService } from '../auth/auth.service.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { projectService } from '../project/project.service.js';
import { projectFolderService } from '../projectFolder/projectFolder.service.js';
import { projectLinksService } from '../projectLinks/projectLinks.service.js';
import { threadService } from '../thread/thread.service.js';
import { sessionName } from './state.js';
import { mergeRelayService } from './mergeRelay.service.js';
import { addRepo, isRepo } from './workspace.js';

// What a thread's session may ask for by tool: the repos and folders this
// machine has, and one of them brought into its thread folder. A worktree is
// a copy on the thread's own branch, so bringing one in changes nothing of the
// operator's and is done on request.

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  system ??= createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

async function known() {
  const [folders, projects] = await Promise.all([
    projectFolderService.findAll(),
    projectService.findAll(),
  ]);
  const names = new Map(projects.map((p) => [p.id, p.name]));
  return folders.map((f) => ({
    id: f.id,
    name: basename(f.path),
    path: f.path,
    project_id: f.project_id,
    project: names.get(f.project_id) ?? null,
  }));
}

export const threadReposService = {
  /** The repos and folders on this machine, by the name to ask for. */
  async list(from: string) {
    const session = await agentSessionService.resolveLive(from);
    if (!session) return null;
    const all = await known();
    if (all.length === 0) return { ok: true, text: 'Mycroft knows no repos on this machine.' };
    const lines = await Promise.all(
      all.map(
        async (r) =>
          `- ${r.name}${r.project && r.project !== r.name ? ` (project ${r.project})` : ''}${(await isRepo(r.path)) ? '' : ': a plain folder, not a git repo'}`,
      ),
    );
    return {
      ok: true,
      text: ['Repos and folders on this machine. Ask for one with bring_repo:', ...lines].join(
        '\n',
      ),
    };
  },

  /** Put a worktree of one repo into the asking session's thread folder. */
  async bring(from: string, wanted: string) {
    const session = await agentSessionService.resolveLive(from);
    if (!session) return null;
    if (session.thread_id === null)
      return {
        ok: false,
        text: 'This session does not belong to a thread, so it has no thread folder to bring a repo into.',
      };
    const own = await threadService.findById(session.thread_id);
    if (!own) return { ok: false, text: 'The thread of this session no longer exists.' };
    // The worker of a piece of the core's work is filed under a thread of its
    // own, and works in the folder of the thread the piece belongs to: the
    // repo is brought in there, where that thread's other pieces find it too.
    const thread =
      own.kind === 'item' && own.parent_id !== null
        ? ((await threadService.findById(own.parent_id)) ?? own)
        : own;
    const term = wanted.trim().toLowerCase();
    const all = await known();
    const hits = all.filter(
      (r) => r.name.toLowerCase() === term || r.project?.toLowerCase() === term,
    );
    const hit = hits[0];
    if (!hit || new Set(hits.map((h) => h.path)).size > 1)
      return {
        ok: false,
        text: hit
          ? `More than one folder answers to "${wanted}": ${hits.map((h) => h.path).join(', ')}. Ask by the folder name.`
          : `Mycroft knows no repo called "${wanted}" on this machine. Call list_repos for the names.`,
      };
    if (!(await isRepo(hit.path)))
      return {
        ok: true,
        text: `${hit.name} is a plain folder at ${hit.path}, not a git repo, so there is no worktree to make. Read it where it is; do not change it unless the operator asked for that.`,
      };
    const slug = sessionName(thread.id, thread.title, 0).replace(/^t\d+-/, '');
    const added = await addRepo(thread.id, slug, hit.path);
    if ('error' in added)
      return { ok: false, text: `Could not make a worktree of ${hit.name}: ${added.error}` };
    await mergeRelayService.note(thread.id, hit.id, added.tree, added.made).catch(() => undefined);
    // Bringing a repo in is the fact of working in it: the thread is that repo's from now on.
    await projectLinksService
      .add(thread.id, hit.project_id, 'repo', await systemActor())
      .catch(() => undefined);
    return { ok: true, text: added.told.join('\n') };
  },
};
