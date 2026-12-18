import { execFile } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { arch, homedir, hostname, platform } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { promisify } from 'node:util';
import type { Actor } from '@hodor/core';
import { machineRepository } from '../machine/machine.repository.js';
import { machineService } from '../machine/machine.service.js';
import { projectService } from '../project/project.service.js';
import { projectFolderService } from '../projectFolder/projectFolder.service.js';
import { repoRepository } from '../repo/repo.repository.js';
import { repoService } from '../repo/repo.service.js';
import { repoNeedRepository } from '../repoNeed/repoNeed.repository.js';
import { repoNeedService } from '../repoNeed/repoNeed.service.js';
import { probeFolder } from '../repoType/folderProbe.js';
import { lookFor } from '../repoType/machineTools.js';
import { recipeFor, TOOLS, type Need, type Tool } from '../repoType/recipe.js';
import { reportText, runHere, setupReport } from '../repoType/setupReport.js';

// A node is a machine Mycroft's sessions work on. This is what Mycroft knows
// of one and does to one: its record, the tools found on it, the checkouts it
// has, and putting a project's repos on it.
//
// Everything here acts on the machine this process runs on. A remote node will
// have to do these for itself and report back; the records are already keyed
// by machine so that nothing else changes when one does.

type MachineRow = NonNullable<Awaited<ReturnType<typeof machineRepository.findById>>>;
type ProjectFolderRow = Awaited<ReturnType<typeof projectFolderService.findAll>>[number];
type RepoRow = Awaited<ReturnType<typeof repoRepository.findAll>>[number];

const run = promisify(execFile);

// PLACEHOLDER, not measured: how long a clone may take before it is given up on.
const CLONE_TIMEOUT_MS = 10 * 60 * 1000;

const HOST = hostname();

async function git(folder: string, ...args: string[]): Promise<string | null> {
  try {
    return (await run('git', ['-C', folder, ...args])).stdout.trim();
  } catch {
    return null;
  }
}

const isTool = (name: string): name is Tool => (TOOLS as readonly string[]).includes(name);

/** What was declared for a repo, as needs; a tool Mycroft cannot look for is left out and named. */
async function declaredFor(repoId: number): Promise<{ needs: Need[]; unknown: string[] }> {
  const rows = await repoNeedRepository.findForRepo(repoId);
  return {
    needs: rows
      .filter((row) => isTool(row.tool))
      .map((row) => ({
        tool: row.tool as Tool,
        ...(row.version ? { version: row.version } : {}),
        why: row.why,
        ...(row.optional ? { optional: true } : {}),
      })),
    unknown: rows.filter((row) => !isTool(row.tool)).map((row) => row.tool),
  };
}

export interface RepoPlan {
  repo: string;
  /** Where it is on this machine, or null when it is not here. */
  folder: string | null;
  /** Where it would be cloned from and to, when it is not here and can be. */
  clone: { from: string; to: string } | null;
  /** Why it cannot be put here, when it cannot. */
  blocked: string | null;
  /** The set-up report for its folder, when it is here. */
  report: string | null;
}

export const nodeService = {
  /** This machine's record, made the first time it is asked for. */
  async here(actor: Actor): Promise<MachineRow> {
    const found = await machineRepository.findByHostname(HOST);
    if (found) return found;
    return machineService.create(
      {
        name: HOST.replace(/\.local$/, ''),
        hostname: HOST,
        platform: `${platform()}-${arch()}`,
        reposRoot: null,
        tools: null,
        surveyedAt: null,
      },
      actor,
    );
  },

  /** Where new clones go on this machine. */
  async setReposRoot(root: string, actor: Actor): Promise<MachineRow> {
    const machine = await this.here(actor);
    return (await machineService.update(machine.id, { reposRoot: root }, actor)) ?? machine;
  },

  /** Look for every tool Mycroft knows of on this machine and record what was found. */
  async survey(actor: Actor): Promise<MachineRow> {
    const machine = await this.here(actor);
    const found = await lookFor(TOOLS, runHere, homedir());
    return (
      (await machineService.update(
        machine.id,
        {
          tools: Object.fromEntries(found),
          surveyedAt: new Date(),
          platform: `${platform()}-${arch()}`,
        },
        actor,
      )) ?? machine
    );
  },

  /**
   * Take up what is already on this machine: a project folder recorded with no
   * machine that exists here becomes this machine's, and one that is a git
   * repo gets a repo record with its remote, which is what lets another
   * machine clone it.
   */
  async adopt(actor: Actor): Promise<string[]> {
    const machine = await this.here(actor);
    const did: string[] = [];
    for (const folder of await projectFolderService.findAll()) {
      if (folder.machine_id !== null && folder.machine_id !== machine.id) continue;
      if (!existsSync(folder.path)) {
        if (folder.machine_id === null) did.push(`not on this machine, left alone: ${folder.path}`);
        continue;
      }
      const patch: { machine_id?: number; repo_id?: number } = {};
      if (folder.machine_id === null) patch.machine_id = machine.id;
      if (
        folder.repo_id === null &&
        (await git(folder.path, 'rev-parse', '--show-toplevel')) === folder.path
      ) {
        const name = basename(folder.path);
        const known = (await repoRepository.findForProject(folder.project_id)).find(
          (r) => r.name === name,
        );
        const head = await git(folder.path, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD');
        const repo =
          known ??
          (await repoService.create(
            {
              name,
              project_id: folder.project_id,
              remoteUrl: await git(folder.path, 'remote', 'get-url', 'origin'),
              defaultBranch: head ? head.replace(/^origin\//, '') : null,
              notes: null,
              aliases: null,
            },
            actor,
          ));
        patch.repo_id = repo.id;
        if (!known) did.push(`recorded the repo ${name} (${repo.remoteUrl ?? 'no remote'})`);
      }
      if (Object.keys(patch).length > 0) {
        await projectFolderService.update(folder.id, patch, actor);
        did.push(`took up ${folder.path}`);
      }
    }
    return did;
  },

  /**
   * Give every repo on this machine that has no declared needs the ones its
   * files state, as records. From then on the records are what is true of the
   * repo: they are edited when the files say too little, and are what another
   * machine is checked against before the repo is ever cloned there.
   */
  async declareFromFiles(actor: Actor): Promise<string[]> {
    const machine = await this.here(actor);
    const did: string[] = [];
    for (const folder of await projectFolderService.findAll()) {
      if (folder.machine_id !== machine.id || folder.repo_id === null) continue;
      if ((await repoNeedRepository.findForRepo(folder.repo_id)).length > 0) continue;
      const needs = recipeFor(probeFolder(folder.path))?.needs ?? [];
      for (const need of needs)
        await repoNeedService.create(
          {
            repo_id: folder.repo_id,
            tool: need.tool,
            version: need.version ?? null,
            why: need.why,
            optional: need.optional === true,
          },
          actor,
        );
      did.push(
        `${basename(folder.path)}: ${needs.length ? needs.map((n) => `${n.tool}${n.version ? ` ${n.version}` : ''}`).join(', ') : 'its files state no needs'}`,
      );
    }
    return did;
  },

  /** What putting a project on this machine takes, repo by repo. Changes nothing. */
  async plan(projectName: string, actor: Actor): Promise<RepoPlan[] | null> {
    const machine = await this.here(actor);
    const project = await projectService.findOne({ name: projectName });
    if (!project) return null;
    const folders = (await projectFolderService.findForProject(project.id)).filter(
      (f) => f.machine_id === machine.id,
    );
    const plans: RepoPlan[] = [];
    for (const repo of await repoRepository.findForProject(project.id)) {
      const folder = folders.find((f) => f.repo_id === repo.id) ?? null;
      plans.push(await planOne(machine, repo, folder));
    }
    return plans;
  },

  /**
   * Put a project's repos on this machine: clone each one that is not here
   * into the machine's repos root and record the folder. Installing what the
   * repo needs is the work of a session, which is told by `setupFor`.
   */
  async deploy(projectName: string, actor: Actor): Promise<RepoPlan[] | null> {
    const first = await this.plan(projectName, actor);
    if (!first) return null;
    const machine = await this.here(actor);
    const project = await projectService.findOne({ name: projectName });
    if (!project) return null;
    for (const item of first) {
      if (!item.clone) continue;
      await mkdir(dirname(item.clone.to), { recursive: true });
      await run('git', ['clone', item.clone.from, item.clone.to], { timeout: CLONE_TIMEOUT_MS });
      const repo = (await repoRepository.findForProject(project.id)).find(
        (r) => r.name === item.repo,
      );
      await projectFolderService.create(
        {
          project_id: project.id,
          path: item.clone.to,
          label: null,
          machine_id: machine.id,
          repo_id: repo?.id ?? null,
        },
        actor,
      );
    }
    return this.plan(projectName, actor);
  },

  /**
   * What the repos in or under a folder need on this machine, as text for a
   * session: its own folder when that is a repo, else each repo brought into
   * it. A worktree is matched to its repo's record through its main checkout.
   */
  async setupFor(cwd: string): Promise<string> {
    const tops = existsSync(join(cwd, '.git'))
      ? [cwd]
      : readdirSync(cwd, { withFileTypes: true })
          .filter((entry) => entry.isDirectory() && existsSync(join(cwd, entry.name, '.git')))
          .map((entry) => join(cwd, entry.name));
    if (tops.length === 0) return reportText(await setupReport(cwd), cwd);
    const texts: string[] = [];
    for (const top of tops) {
      const common = await git(top, 'rev-parse', '--path-format=absolute', '--git-common-dir');
      const main = common ? dirname(common) : top;
      const folder = await projectFolderService.findContaining(main);
      const declared =
        folder?.repo_id != null ? await declaredFor(folder.repo_id) : { needs: [], unknown: [] };
      texts.push(reportText(await setupReport(top, declared.needs), top));
      if (declared.unknown.length)
        texts.push(
          `Also declared for it, which Mycroft cannot look for itself: ${declared.unknown.join(', ')}.`,
        );
    }
    return texts.join('\n\n');
  },
};

async function planOne(
  machine: MachineRow,
  repo: RepoRow,
  folder: ProjectFolderRow | null,
): Promise<RepoPlan> {
  if (folder) {
    const declared = await declaredFor(repo.id);
    return {
      repo: repo.name,
      folder: folder.path,
      clone: null,
      blocked: null,
      report: reportText(await setupReport(folder.path, declared.needs), folder.path),
    };
  }
  const blocked = !repo.remoteUrl
    ? 'no remote is recorded for it, so there is nothing to clone'
    : !machine.reposRoot
      ? 'this machine has no repos root recorded, so there is nowhere to clone it to'
      : existsSync(join(machine.reposRoot, repo.name))
        ? `${join(machine.reposRoot, repo.name)} already exists and is not recorded: look at it first`
        : null;
  return {
    repo: repo.name,
    folder: null,
    clone:
      blocked || !repo.remoteUrl || !machine.reposRoot
        ? null
        : { from: repo.remoteUrl, to: join(machine.reposRoot, repo.name) },
    blocked,
    report: null,
  };
}
