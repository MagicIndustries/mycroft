import { execFile } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createSystemActor, type Actor } from '@hodor/core';
import { alerts, deployments } from '#providers';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { bridgeService } from '../bridge/bridge.service.js';
import { deployTargetService } from '../deployTarget/deployTarget.service.js';
import { deploymentService } from '../deployment/deployment.service.js';
import { environmentService } from '../environment/environment.service.js';
import { instructionPartService } from '../instructionPart/instructionPart.service.js';
import { projectService } from '../project/project.service.js';
import { projectFolderService } from '../projectFolder/projectFolder.service.js';
import { secretService } from '../secret/secret.service.js';
import type { DeployRunner, StepResult } from './deployProvider.js';
import { logOf, releaseId } from './wording.js';

// Deployments Mycroft makes itself.
//
// A deploy TARGET says where one project goes in one environment and how (an
// adapter and its settings). A DEPLOYMENT is one release sent to a target: who
// asked, what was run, how it ended. A session asks with a tool and never
// holds the credentials; an environment marked "needs approval" holds every
// deployment a session asks for until the operator says yes. The operator's
// own deployments from the console are not held.
//
// A deployment runs inside this process, in its own folder under
// ~/.mycroft/deploys, never in a project's working folder. One that was
// running when Mycroft stopped is marked failed the next time anything looks.

type Target = NonNullable<Awaited<ReturnType<typeof deployTargetService.findById>>>;
type Deployment = NonNullable<Awaited<ReturnType<typeof deploymentService.findById>>>;
export type DeployAnswer = { ok: boolean; text: string };

// PLACEHOLDER, not measured: the longest one step may take. An image build
// under emulation is the slow one; replace with a figure from real runs.
const STEP_TIMEOUT_MS = 30 * 60_000;
// What a step's command is given from Mycroft's own environment and nothing
// else: Mycroft's environment holds its own credentials.
const PASSED_ON = ['PATH', 'HOME', 'LANG', 'TMPDIR', 'USER', 'SSH_AUTH_SOCK', 'DOCKER_HOST'];

const running = new Set<number>();

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  if (!system) system = createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

const shell: DeployRunner = (command, cwd, env) =>
  new Promise((resolve) => {
    execFile(
      '/bin/sh',
      ['-c', command],
      { cwd, env, timeout: STEP_TIMEOUT_MS, maxBuffer: 64 * 1024 * 1024 },
      (error, stdout, stderr) => {
        const status = error
          ? error.killed
            ? `\n[stopped after ${STEP_TIMEOUT_MS / 60_000} minutes]`
            : `\n[exit ${String(error.code ?? 'error')}]`
          : '';
        resolve({ ok: !error, output: `${stdout}${stderr ? `\n${stderr}` : ''}${status}`.trim() });
      },
    );
  });

const originOf = (folder: string) =>
  new Promise<string | null>((resolve) => {
    execFile('git', ['-C', folder, 'remote', 'get-url', 'origin'], (error, stdout) =>
      resolve(error ? null : stdout.trim() || null),
    );
  });

/** Where a project's code is fetched from: the remote of the first of its folders that has one. */
async function repoOf(project_id: number): Promise<string | null> {
  for (const folder of await projectFolderService.findForProject(project_id)) {
    const origin = await originOf(folder.path);
    if (origin) return origin;
  }
  return null;
}

/** Mark as failed whatever this process is not running but the record says is. */
async function settleStale(): Promise<void> {
  for (const open of await deploymentService.findOpen()) {
    if (open.state !== 'running' || running.has(open.id)) continue;
    await deploymentService.update(
      open.id,
      {
        state: 'failed',
        finishedAt: new Date(),
        log: `${open.log ?? ''}\n\nMycroft stopped while this was running. What reached the box is unknown: look before deploying again.`.trim(),
      },
      await systemActor(),
    );
  }
}

async function describe(target: Target) {
  const [project, environment] = await Promise.all([
    projectService.findById(target.project_id),
    environmentService.findById(target.environment_id),
  ]);
  return { project, environment };
}

async function finish(deployment: Deployment, target: Target, ok: boolean, steps: StepResult[]) {
  const actor = await systemActor();
  const failedAt = steps.find((step) => !step.ok && !step.skipped);
  await deploymentService.update(
    deployment.id,
    { state: ok ? 'done' : 'failed', finishedAt: new Date(), log: logOf(steps) },
    actor,
  );
  const summary = ok
    ? `${deployment.ref} is deployed to ${target.name}.`
    : `Deploying ${deployment.ref} to ${target.name} failed at "${failedAt?.title ?? 'a step'}".`;
  await alerts.send({ kind: 'deploy', title: summary, body: `Deployment #${deployment.id}.` });
  if (deployment.fromSession_id)
    await bridgeService.sendFromOperator(
      deployment.fromSession_id,
      `${summary} (deployment #${deployment.id})${ok ? '' : `\n\n${failedAt?.output.slice(-2000) ?? ''}`}`,
      actor,
    );
}

/** Do the deployment. Never throws: every ending is written to the record. */
async function run(id: number): Promise<void> {
  const actor = await systemActor();
  const deployment = await deploymentService.findById(id);
  if (!deployment || deployment.state !== 'queued' || running.has(id)) return;
  const target = await deployTargetService.findById(deployment.target_id);
  if (!target) return;
  running.add(id);
  const cwd = join(homedir(), '.mycroft', 'deploys', String(id));
  const done: StepResult[] = [];
  try {
    const repo = await repoOf(target.project_id);
    const release = {
      ref: deployment.ref,
      id: deployment.releaseId ?? releaseId(id),
      repo: repo ?? '',
    };
    const plan = repo
      ? deployments.plan(target.adapter, target.settings, release)
      : { error: 'None of the project’s folders has a git remote to fetch the code from.' };
    if ('error' in plan) {
      await finish(deployment, target, false, [{ title: 'Plan', ok: false, output: plan.error }]);
      return;
    }
    await rm(cwd, { recursive: true, force: true });
    await mkdir(cwd, { recursive: true, mode: 0o700 });
    await deploymentService.update(id, { state: 'running', startedAt: new Date(), log: '' }, actor);
    const baseEnv = Object.fromEntries(
      PASSED_ON.flatMap((key) => (process.env[key] ? [[key, process.env[key] as string]] : [])),
    );
    // Command-line tools Mycroft installed for itself (ansible among them) are found first.
    baseEnv['PATH'] = `${join(homedir(), '.mycroft', 'tools', 'bin')}:${baseEnv['PATH'] ?? ''}`;
    const held = await secretService.findAll();
    const result = await deployments.run(plan, {
      cwd,
      baseEnv,
      runner: shell,
      // Only a secret of the target's own project or organisation, or a shared one.
      reveal: async (name) => {
        const project = await projectService.findById(target.project_id);
        const secret = held.find(
          (s) =>
            s.name === name &&
            (s.project_id === null || s.project_id === target.project_id) &&
            (s.organisation_id === null || s.organisation_id === project?.organisation_id),
        );
        if (!secret) return null;
        const revealed = await secretService.reveal(
          secret.id,
          { session_id: null, purpose: `Deployment #${id} to ${target.name}` },
          actor,
        );
        return revealed && 'value' in revealed ? revealed.value : null;
      },
      onStep: async (step) => {
        done.push(step);
        await deploymentService.update(id, { log: logOf(done) }, actor);
      },
    });
    await finish(deployment, target, result.ok, result.steps);
  } catch (error) {
    await finish(deployment, target, false, [
      ...done,
      {
        title: 'Mycroft',
        ok: false,
        output: error instanceof Error ? error.message : String(error),
      },
    ]);
  } finally {
    running.delete(id);
    await rm(cwd, { recursive: true, force: true }).catch(() => {});
  }
}

async function open(
  target: Target,
  ref: string,
  from: { session_id: number | null; reason: string | null },
  held: boolean,
  actor: Actor,
) {
  const row = await deploymentService.create(
    {
      target_id: target.id,
      ref,
      releaseId: null,
      state: held ? 'held' : 'queued',
      fromSession_id: from.session_id,
      reason: from.reason,
      log: null,
      decidedAt: held ? null : new Date(),
      startedAt: null,
      finishedAt: null,
    },
    actor,
  );
  const withId =
    (await deploymentService.update(row.id, { releaseId: releaseId(row.id) }, actor)) ?? row;
  if (!held) void run(withId.id);
  return withId;
}

async function busy(target: Target): Promise<Deployment | undefined> {
  await settleStale();
  return (await deploymentService.findOpen()).find((d) => d.target_id === target.id);
}

export const deploymentsService = {
  /** Where a session's project can be deployed. Null when nothing live answers to it. */
  async targets(from: string): Promise<DeployAnswer | null> {
    const session = await agentSessionService.resolveLive(from);
    if (!session) return null;
    const own = (await deployTargetService.findAll()).filter(
      (target) => target.project_id === session.project_id,
    );
    if (own.length === 0)
      return { ok: true, text: 'Mycroft has no deploy targets recorded for this project.' };
    const lines = await Promise.all(
      own.map(async (target) => {
        const { environment } = await describe(target);
        const playbook = target.playbook_id
          ? await instructionPartService.findById(target.playbook_id)
          : undefined;
        return `${target.name}: the ${environment?.name ?? 'unknown'} environment${environment?.needsApproval ? ' (every deployment waits for the operator’s yes)' : ''}.${playbook ? ` Read the playbook ${playbook.name} with get_part first.` : ''}${target.notes ? ` ${target.notes.trim()}` : ''}`;
      }),
    );
    return {
      ok: true,
      text: `${lines.join('\n')}\n\nDeploy with request_deploy, giving the target and a branch or tag that is pushed. Mycroft does the deployment and holds the credentials; do not deploy by any other route.`,
    };
  },

  /** What a deployment of this ref to this target would run. Nothing is run. */
  async plan(target_id: number, ref: string) {
    const target = await deployTargetService.findById(target_id);
    if (!target) return undefined;
    const repo = await repoOf(target.project_id);
    if (!repo)
      return { error: 'None of the project’s folders has a git remote to fetch the code from.' };
    const plan = deployments.plan(target.adapter, target.settings, { ref, id: 'RELEASE-ID', repo });
    if ('error' in plan) return plan;
    return {
      steps: plan.map((step) => ({
        title: step.title,
        command: step.command,
        secrets: Object.values(step.secrets ?? {}).filter((v, i, all) => all.indexOf(v) === i),
        always: step.always === true,
      })),
    };
  },

  /** A session asks for a deployment. Null when nothing live answers to it. */
  async ask(input: {
    from: string;
    target: string;
    ref: string;
    reason: string;
  }): Promise<DeployAnswer | null> {
    const session = await agentSessionService.resolveLive(input.from);
    if (!session) return null;
    const target = (await deployTargetService.findAll()).find(
      (t) => t.project_id === session.project_id && t.name === input.target.trim(),
    );
    if (!target)
      return {
        ok: false,
        text: 'This project has no deploy target of that name. See list_deploy_targets.',
      };
    const under = await busy(target);
    if (under)
      return {
        ok: false,
        text: `Deployment #${under.id} to ${target.name} is not over yet (${under.state}). Wait for it.`,
      };
    const { environment } = await describe(target);
    const held = environment?.needsApproval ?? true;
    const row = await open(
      target,
      input.ref.trim(),
      { session_id: session.id, reason: input.reason },
      held,
      await systemActor(),
    );
    await alerts.send({
      kind: 'deploy',
      title: `${session.title} asks to deploy ${row.ref} to ${target.name}`,
      body: `${input.reason} ${held ? 'It waits for your yes.' : 'It has started.'}`,
    });
    if (held) await agentSessionService.announce(session.id);
    return {
      ok: true,
      text: held
        ? `Deployment #${row.id} is recorded and waits for the operator's yes, because ${environment?.name ?? 'that environment'} asks for it. You will get a message when it is decided and again when it ends.`
        : `Deployment #${row.id} has started. You will get a message when it ends; deploy_status ${row.id} shows how far it has got.`,
    };
  },

  /** How a deployment stands, for the session of the project it belongs to. */
  async status(from: string, id: number): Promise<DeployAnswer | null> {
    const session = await agentSessionService.resolveLive(from);
    if (!session) return null;
    await settleStale();
    const row = await deploymentService.findById(id);
    const target = row ? await deployTargetService.findById(row.target_id) : undefined;
    if (!row || !target || target.project_id !== session.project_id)
      return { ok: false, text: 'This project has no deployment of that number.' };
    return {
      ok: true,
      text: `Deployment #${row.id} of ${row.ref} to ${target.name}: ${row.state}.\n\n${(row.log ?? '').slice(-4000)}`.trim(),
    };
  },

  /** The operator deploys from the console. Not held: the one who would be asked is asking. */
  async askAsOperator(input: { target_id: number; ref: string }, actor: Actor) {
    const target = await deployTargetService.findById(input.target_id);
    if (!target) return undefined;
    const under = await busy(target);
    if (under) return { error: `Deployment #${under.id} to ${target.name} is not over yet.` };
    const planned = await this.plan(target.id, input.ref);
    if (planned && 'error' in planned) return planned;
    const row = await open(
      target,
      input.ref.trim(),
      { session_id: null, reason: null },
      false,
      actor,
    );
    return { id: row.id, status: row.state as string };
  },

  /** Deployments that wait for the operator. */
  async pending() {
    return (await deploymentService.findOpen()).filter((d) => d.state === 'held');
  },

  /** The operator's answer to a held deployment. */
  async decide(
    id: number,
    input: { decision: 'allow' | 'deny'; message?: string | null | undefined },
    actor: Actor,
  ) {
    const row = await deploymentService.findById(id);
    if (!row) return undefined;
    if (row.state !== 'held') return { error: 'That deployment has already been decided.' };
    const allowed = input.decision === 'allow';
    await deploymentService.update(
      id,
      {
        state: allowed ? 'queued' : 'declined',
        decidedAt: new Date(),
        ...(allowed ? {} : { finishedAt: new Date() }),
      },
      actor,
    );
    if (row.fromSession_id)
      await bridgeService.sendFromOperator(
        row.fromSession_id,
        `Your deployment #${id} of ${row.ref} ${allowed ? 'was allowed and has started' : 'was declined'}.${input.message ? `\n\n${input.message}` : ''}`,
        actor,
      );
    if (allowed) void run(id);
    return { id, status: allowed ? 'queued' : 'declined' };
  },
};
