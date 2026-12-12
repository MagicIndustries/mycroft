import { execFile } from 'node:child_process';
import { createSystemActor, type Actor } from '@hodor/core';
import { alerts } from '#providers';
import { authService } from '../auth/auth.service.js';
import { projectService } from '../project/project.service.js';
import { projectFolderService } from '../projectFolder/projectFolder.service.js';
import { repoRefService } from '../repoRef/repoRef.service.js';
import { changesSince, parseLsRemote, refsOf, type Change } from './remote.js';

// Telling the operator when a watched project's repo changes: new commits on
// its main branch, or a new tag. Only projects with `alertsOnChanges` set are
// looked at. The remote is read with `git ls-remote`, which changes nothing in
// the checkout. The folder is read on this machine; a remote node will have
// to look for itself.

// PLACEHOLDER, not measured: how long one remote may take to answer.
const REMOTE_TIMEOUT_MS = 30_000;

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  if (!system) system = createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

/** What a folder's remote holds, as text; null when it cannot be read (no remote, no network). */
function lsRemote(folder: string): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      'git',
      ['ls-remote', '--symref', 'origin', 'HEAD', 'refs/tags/*'],
      {
        cwd: folder,
        timeout: REMOTE_TIMEOUT_MS,
        // Never stop to ask for a password or a host key.
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_SSH_COMMAND: 'ssh -o BatchMode=yes' },
        maxBuffer: 16 * 1024 * 1024,
      },
      (error, stdout) => resolve(error ? null : stdout),
    );
  });
}

const say = (change: Change) =>
  change.kind === 'tag'
    ? `new tag ${change.ref}`
    : `${change.ref} moved to ${change.sha.slice(0, 8)}${change.from ? ` (was ${change.from.slice(0, 8)})` : ''}`;

export interface FolderResult {
  project: string;
  folder: string;
  /** Null when the remote could not be read. */
  changes: Change[] | null;
}

export const repoChangesService = {
  /** Look at every watched project's remote once, alert on what is new, and remember what was seen. */
  async check(): Promise<FolderResult[]> {
    const actor = await systemActor();
    const watched = (await projectService.findAll()).filter((project) => project.alertsOnChanges);
    const results: FolderResult[] = [];
    for (const project of watched) {
      for (const folder of await projectFolderService.findForProject(project.id)) {
        const text = await lsRemote(folder.path);
        if (text === null) {
          results.push({ project: project.name, folder: folder.path, changes: null });
          continue;
        }
        const now = parseLsRemote(text);
        const rows = await repoRefService.findForFolder(folder.id);
        const seen = new Map(rows.map((row) => [row.ref, row.sha]));
        const changes = changesSince(seen, now);
        const byRef = new Map(rows.map((row) => [row.ref, row]));
        for (const [ref, sha] of refsOf(now)) {
          const row = byRef.get(ref);
          if (!row) await repoRefService.create({ folder_id: folder.id, ref, sha }, actor);
          else if (row.sha !== sha) await repoRefService.update(row.id, { sha }, actor);
        }
        if (changes.length > 0)
          await alerts.send({
            kind: 'change',
            title: `${project.name} changed`,
            body: changes.map(say).join('; '),
          });
        results.push({ project: project.name, folder: folder.path, changes });
      }
    }
    return results;
  },
};
