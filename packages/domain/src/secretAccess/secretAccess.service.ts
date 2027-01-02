import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { createSystemActor, type Actor } from '@hodor/core';
import { alerts } from '#providers';
import type {
  BridgeAccessAnswer,
  BridgeAccessAsk,
  BridgeAccessRun,
} from '@app/shared/bridge/bridge.schemas.js';
import { accessRequestService } from '../accessRequest/accessRequest.service.js';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { projectService } from '../project/project.service.js';
import { environmentService } from '../environment/environment.service.js';
import { serviceService } from '../service/service.service.js';
import { secretService } from '../secret/secret.service.js';
import { secretGrantService } from '../secretGrant/secretGrant.service.js';
import { threadService } from '../thread/thread.service.js';
import { mycroftHome } from '../home.js';

// How a session comes to use a secret.
//
// A session can see which secrets exist for its project (never their values),
// ask for one with a reason, and, once granted, have Mycroft run a command
// with the value in one environment variable. The value goes to that one
// process and is removed from what comes back, so the model does not see it.
// Asking is an escalation: it is recorded and put in front of the operator.

type Session = NonNullable<Awaited<ReturnType<typeof agentSessionService.resolveLive>>>;
type Secret = Awaited<ReturnType<typeof secretService.findAll>>[number];

// PLACEHOLDER, not measured: how long a command run with a secret may take
// before it is stopped. Replace from how long real deploys and API calls take.
const RUN_TIMEOUT_MS = 120_000;
// PLACEHOLDER, not measured: the most output handed back to the model.
const OUTPUT_LIMIT_CHARS = 20_000;

// The command gets these from Mycroft's own environment and nothing else:
// Mycroft's environment holds its own credentials, which a session's command
// must not inherit.
const PASSED_ON = ['PATH', 'HOME', 'USER', 'SHELL', 'LANG', 'TMPDIR'];

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  if (!system) system = createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

/** The secrets a session's project may be given: its own, its organisation's, and shared ones. */
async function visibleTo(session: Session): Promise<Secret[]> {
  const project = session.project_id
    ? await projectService.findById(session.project_id)
    : undefined;
  const organisation_id = project?.organisation_id ?? null;
  return (await secretService.findAll()).filter(
    (secret) =>
      secret.retiredAt === null &&
      (secret.project_id === null || secret.project_id === session.project_id) &&
      (secret.organisation_id === null || secret.organisation_id === organisation_id),
  );
}

/**
 * Whether a session holds a secret. A worker on a piece of a thread's work
 * also holds what the operator allowed an earlier worker of that same thread:
 * the operator allows the thread's work, and which session does it is not
 * theirs to follow (thread 720, 2027-01-02: each restart of the piece was a
 * new session that asked again). The grant carried over is written down as
 * the session's own, with where it came from, and ends when the first would.
 */
async function holds(secret: Secret, session: Session): Promise<boolean> {
  if (await secretGrantService.findLive(secret.id, session.id)) return true;
  if (session.thread_id === null) return false;
  const place = await threadService.findById(session.thread_id);
  if (place?.kind !== 'item' || place.parent_id === null) return false;
  const beside = (await threadService.findChildren(place.parent_id)).filter(
    (t) => t.kind === 'item' && t.id !== place.id,
  );
  if (beside.length === 0) return false;
  const others = await agentSessionService.findForThreads(beside.map((t) => t.id));
  const earlier = await secretGrantService.findLiveAmong(
    secret.id,
    others.map((s) => s.id),
  );
  if (!earlier) return false;
  await secretGrantService.give(
    {
      secret_id: secret.id,
      session_id: session.id,
      reason:
        `Carried over from session #${earlier.session_id}, which worked for the same thread. ${earlier.reason ?? ''}`.trim(),
      expiresAt: earlier.expiresAt,
    },
    await systemActor(),
  );
  return true;
}

/** Take every copy of a value out of text. */
export function redact(text: string, value: string, name: string): string {
  return value.length === 0 ? text : text.split(value).join(`[secret ${name}]`);
}

function shell(command: string, cwd: string, env: Record<string, string>): Promise<string> {
  return new Promise((resolve) => {
    execFile(
      '/bin/sh',
      ['-c', command],
      { cwd, env, timeout: RUN_TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024 },
      (error, stdout, stderr) => {
        const status = error
          ? error.killed
            ? `\n[stopped after ${RUN_TIMEOUT_MS / 1000} seconds]`
            : `\n[exit ${String(error.code ?? 'error')}]`
          : '';
        resolve(`${stdout}${stderr ? `\n${stderr}` : ''}${status}`.trim());
      },
    );
  });
}

export const secretAccessService = {
  /** What a session may ask for, and what it already holds. Null when nothing live answers to it. */
  async list(from: string) {
    const session = await agentSessionService.resolveLive(from);
    if (!session) return null;
    const secrets = await visibleTo(session);
    const services = await serviceService.names();
    const environments = await environmentService.names();
    return Promise.all(
      secrets.map(async (secret) => ({
        secret: secret.name,
        service: services.get(secret.service_id ?? 0) ?? 'unnamed',
        level: secret.level,
        environment: environments.get(secret.environment_id ?? 0) ?? 'any',
        description: secret.description,
        granted: await holds(secret, session),
      })),
    );
  },

  /** Record a session's request for a secret and put it in front of the operator. */
  async ask(input: BridgeAccessAsk): Promise<BridgeAccessAnswer | null> {
    const session = await agentSessionService.resolveLive(input.from);
    if (!session) return null;
    const secret = (await visibleTo(session)).find((s) => s.name === input.secret);
    if (!secret) {
      return {
        ok: false,
        text: 'There is no secret of that name for this project. See list_access.',
      };
    }
    if (await holds(secret, session)) {
      return { ok: true, text: 'You already hold that. Use run_with_secret.' };
    }
    const pending = (await accessRequestService.findPending()).find(
      (request) => request.session_id === session.id && request.secret_id === secret.id,
    );
    if (!pending) {
      await accessRequestService.create(
        {
          session_id: session.id,
          secret_id: secret.id,
          reason: input.reason,
          status: 'pending',
          message: null,
          decidedAt: null,
        },
        await systemActor(),
      );
      await alerts.send({
        kind: 'access',
        title: `${session.title} asks for ${secret.name}`,
        body: `${(await serviceService.nameOf(secret.service_id)) ?? 'unnamed'}, ${secret.level}, ${(await environmentService.nameOf(secret.environment_id)) ?? 'any environment'}. Its reason: ${input.reason}`,
      });
      await agentSessionService.announce(session.id);
    }
    return {
      ok: true,
      text: 'Asked. The operator decides; you will get a message with the answer. Carry on with work that does not need it.',
    };
  },

  /** Requests nobody has answered, with the name of what was asked for. */
  async pending() {
    const requests = await accessRequestService.findPending();
    if (requests.length === 0) return [];
    const names = new Map((await secretService.findAll()).map((s) => [s.id, s.name]));
    return requests.map((request) => ({
      id: request.id,
      session_id: request.session_id,
      secret: names.get(request.secret_id) ?? `#${request.secret_id}`,
      reason: request.reason,
      createdAt: request.createdAt,
    }));
  },

  /** The operator's answer. Allowing gives the session a grant for as long as it lives. */
  async decide(
    id: number,
    input: { decision: 'allow' | 'deny'; message?: string | undefined },
    actor: Actor,
    now = new Date(),
  ) {
    const request = await accessRequestService.findById(id);
    if (!request) return undefined;
    if (request.status !== 'pending') return { error: 'That was already answered.' };
    const secret = await secretService.findById(request.secret_id);
    const name = secret?.name ?? `#${request.secret_id}`;
    const allowed = input.decision === 'allow';
    if (allowed) {
      await secretGrantService.give(
        { secret_id: request.secret_id, session_id: request.session_id, reason: request.reason },
        actor,
      );
    }
    const updated = await accessRequestService.update(
      id,
      {
        status: allowed ? 'allowed' : 'denied',
        message: input.message ?? null,
        decidedAt: now,
      },
      actor,
    );
    return {
      id,
      status: updated?.status ?? (allowed ? 'allowed' : 'denied'),
      session_id: request.session_id,
      told: allowed
        ? `You have been granted "${name}". Use run_with_secret to run a command with it.`
        : `Your request for "${name}" was denied.${input.message ? ` ${input.message}` : ''}`,
    };
  },

  /** Run a session's command with a secret it holds, and give back the output without the value. */
  async run(input: BridgeAccessRun): Promise<BridgeAccessAnswer | null> {
    const session = await agentSessionService.resolveLive(input.from);
    if (!session) return null;
    if (PASSED_ON.includes(input.env)) {
      return { ok: false, text: `"${input.env}" cannot be used to carry a secret.` };
    }
    const secret = (await visibleTo(session)).find((s) => s.name === input.secret);
    if (!secret) {
      return {
        ok: false,
        text: 'There is no secret of that name for this project. See list_access.',
      };
    }
    // What was allowed for the thread's work is this session's too, before it is looked up.
    await holds(secret, session);
    const revealed = await secretService.reveal(
      secret.id,
      { session_id: session.id, purpose: input.command },
      await systemActor(),
    );
    if (!revealed || 'error' in revealed) {
      return {
        ok: false,
        text: 'You have not been granted that secret. Ask for it with request_access and a reason.',
      };
    }
    const env: Record<string, string> = { [input.env]: revealed.value };
    for (const key of PASSED_ON) {
      const value = process.env[key];
      if (value !== undefined) env[key] = value;
    }
    // Command-line tools Mycroft installed for its connections are found first.
    env['PATH'] = `${join(mycroftHome(), 'tools', 'bin')}:${env['PATH'] ?? ''}`;
    const output = redact(
      await shell(input.command, session.cwd, env),
      revealed.value,
      secret.name,
    );
    return {
      ok: true,
      text:
        output.length > OUTPUT_LIMIT_CHARS
          ? `${output.slice(0, OUTPUT_LIMIT_CHARS)}\n[cut: ${output.length} characters in all]`
          : output || '(no output)',
    };
  },
};
