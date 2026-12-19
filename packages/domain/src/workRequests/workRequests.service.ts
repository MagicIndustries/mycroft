import { createSystemActor, type Actor } from '@hodor/core';
import { alerts } from '#providers';
import { agentSessionService } from '../agentSession/agentSession.service.js';
import { authService } from '../auth/auth.service.js';
import { bridgeService } from '../bridge/bridge.service.js';
import { projectService } from '../project/project.service.js';
import { workRequestService } from '../workRequest/workRequest.service.js';
import { openingPrompt, workerTitle } from './wording.js';

// Work one project's session asks of another project.
//
// A session that needs a change somewhere else does not edit that repo and
// does not leave a ticket for a person to carry over. It asks Mycroft, which
// records the request, starts a session in the other project to do it (at
// once, or after the operator's yes, by that project's setting), and brings
// the result back to the session that asked.

type Request = NonNullable<Awaited<ReturnType<typeof workRequestService.findById>>>;
export type WorkAnswer = { ok: boolean; text: string };

let system: Actor | null = null;
async function systemActor(): Promise<Actor> {
  if (!system) system = createSystemActor((await authService.seedSystem()).user_id);
  return system;
}

/** Start a session in the target project to do the work. */
async function dispatch(request: Request, actor: Actor): Promise<Request> {
  const project = await projectService.findById(request.toProject_id);
  const asker = request.fromSession_id
    ? await agentSessionService.findById(request.fromSession_id)
    : undefined;
  const started = project
    ? await bridgeService.start(
        {
          project_id: project.id,
          title: workerTitle(project.name, request.id),
          task: request.title,
          model: 'default',
          body: openingPrompt(request, asker?.title ?? null),
        },
        actor,
        undefined,
        undefined,
        // Mycroft starts it, on another session's ask when one made the request.
        asker
          ? { startedBy: 'session', parent_session_id: asker.id }
          : { startedBy: 'mycroft', parent_session_id: null },
      )
    : null;
  if (!started || 'error' in started) {
    const why = started?.error ?? 'its project no longer exists';
    return finishAs(request, 'failed', `Mycroft could not start a session for it: ${why}`, actor);
  }
  return (await workRequestService.update(request.id, { state: 'working' }, actor)) ?? request;
}

/** Close a request and tell the session that asked how it ended. */
async function finishAs(
  request: Request,
  state: 'done' | 'declined' | 'failed',
  result: string,
  actor: Actor,
  toSession_id: number | null = request.toSession_id,
): Promise<Request> {
  const closed =
    (await workRequestService.update(
      request.id,
      { state, result, finishedAt: new Date(), toSession_id },
      actor,
    )) ?? request;
  const project = await projectService.findById(request.toProject_id);
  // A request the operator declined is not news to them.
  if (project?.alertsOnRequests && state !== 'declined')
    await alerts.send({
      kind: 'work',
      title: `Request #${request.id} to ${project.name} ${state === 'done' ? 'is done' : 'failed'}`,
      body: `${request.title}. ${result}`,
    });
  if (request.fromSession_id) {
    const how =
      state === 'done' ? 'is done' : state === 'declined' ? 'was declined' : 'could not be done';
    await bridgeService.sendFromOperator(
      request.fromSession_id,
      `Your request #${request.id} to ${project?.name ?? 'another project'} ("${request.title}") ${how}.\n\n${result}`,
      actor,
    );
  }
  return closed;
}

export const workRequestsService = {
  /** The projects a session can ask work of. Null when nothing live answers to it. */
  async projects(from: string) {
    const session = await agentSessionService.resolveLive(from);
    if (!session) return null;
    const all = await projectService.findAll();
    return all
      .filter((project) => project.id !== session.project_id)
      .map((project) => ({
        project: project.name,
        description: project.description,
        needsApproval: project.requestsNeedApproval,
      }));
  },

  /** A session asks for work in another project. Null when nothing live answers to it. */
  async ask(input: {
    from: string;
    project: string;
    title: string;
    body: string;
  }): Promise<WorkAnswer | null> {
    const session = await agentSessionService.resolveLive(input.from);
    if (!session) return null;
    const actor = await systemActor();
    const target = (await projectService.findAll()).find(
      (project) => project.name.toLowerCase() === input.project.trim().toLowerCase(),
    );
    if (!target)
      return { ok: false, text: 'Mycroft has no project of that name. See list_projects.' };
    if (target.id === session.project_id)
      return { ok: false, text: 'That is your own project: do the work yourself.' };
    const held = target.requestsNeedApproval;
    const request = await workRequestService.create(
      {
        fromSession_id: session.id,
        fromProject_id: session.project_id,
        toProject_id: target.id,
        title: input.title,
        body: input.body,
        state: 'held',
        toSession_id: null,
        result: null,
        decidedAt: held ? null : new Date(),
        finishedAt: null,
      },
      actor,
    );
    if (target.alertsOnRequests)
      await alerts.send({
        kind: 'work',
        title: `${session.title} asks ${target.name} for work`,
        body: `${input.title}. ${held ? 'It waits for your yes.' : 'It is being done on request.'}`,
      });
    if (held) {
      await agentSessionService.announce(session.id);
      return {
        ok: true,
        text: `Request #${request.id} is recorded and waits for the operator's yes, because ${target.name} asks for that. You will get a message when it is decided and again when it is done. Carry on with what does not depend on it, or stop and say you are waiting.`,
      };
    }
    const sent = await dispatch(request, actor);
    return sent.state === 'working'
      ? {
          ok: true,
          text: `Request #${request.id} is with a session of ${target.name}. You will get a message with the result. Carry on with what does not depend on it, or stop and say you are waiting.`,
        }
      : { ok: false, text: sent.result ?? 'It could not be started.' };
  },

  /**
   * The operator asks a project for work from the console. Nothing is held:
   * the person who would be asked for a yes is the one asking.
   */
  async askAsOperator(input: { project_id: number; title: string; body: string }, actor: Actor) {
    const target = await projectService.findById(input.project_id);
    if (!target) return undefined;
    const request = await workRequestService.create(
      {
        fromSession_id: null,
        fromProject_id: null,
        toProject_id: target.id,
        title: input.title,
        body: input.body,
        state: 'held',
        toSession_id: null,
        result: null,
        decidedAt: new Date(),
        finishedAt: null,
      },
      actor,
    );
    const sent = await dispatch(request, actor);
    return sent.state === 'working'
      ? { id: sent.id, status: sent.state as string }
      : { error: sent.result ?? 'It could not be started.' };
  },

  /** Requests that wait for the operator. */
  pending: () => workRequestService.findHeld(),

  /** The operator's answer to a held request. */
  async decide(
    id: number,
    input: { decision: 'allow' | 'deny'; message?: string | null | undefined },
    actor: Actor,
  ) {
    const request = await workRequestService.findById(id);
    if (!request) return undefined;
    if (request.state !== 'held') return { error: 'That request has already been decided.' };
    const decided =
      (await workRequestService.update(id, { decidedAt: new Date() }, actor)) ?? request;
    const after =
      input.decision === 'allow'
        ? await dispatch(decided, actor)
        : await finishAs(
            decided,
            'declined',
            input.message?.trim() || 'The operator said no.',
            actor,
          );
    return { id: after.id, status: after.state as string };
  },

  /** The session doing a request reports how it ended. Null when nothing live answers to it. */
  async finish(input: {
    from: string;
    id: number;
    result: string;
    failed?: boolean | undefined;
  }): Promise<WorkAnswer | null> {
    const session = await agentSessionService.resolveLive(input.from);
    if (!session) return null;
    const request = await workRequestService.findById(input.id);
    const project = request ? await projectService.findById(request.toProject_id) : undefined;
    if (!request || !project || session.title !== workerTitle(project.name, request.id))
      return { ok: false, text: 'That request was not given to this session.' };
    if (request.state !== 'working')
      return { ok: false, text: `That request is already ${request.state}.` };
    await finishAs(
      request,
      input.failed ? 'failed' : 'done',
      input.result,
      await systemActor(),
      session.id,
    );
    return { ok: true, text: 'Recorded, and the session that asked has been told.' };
  },
};
