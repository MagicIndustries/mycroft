import {
  defineRouter,
  requestContext,
  Conflict,
  Forbidden,
  NotFound,
  Unauthorized,
} from '@hodor/core';
import { agentSessionContract } from '@app/shared/agentSession/agentSession.contract.js';
import { agentSessionCapabilities as caps } from '@app/shared/agentSession/agentSession.capabilities.js';
import { agentSessionController as controller } from '@app/domain/agentSession/agentSession.controller.js';

// The per-surface contract implementation: permission checks and response
// shaping live HERE (per-API rules); workflows live in the domain controller.
// hodor sync wires this file into routers.gen.ts automatically.

function actorOf(request: Parameters<typeof requestContext>[0]) {
  const { actor } = requestContext(request);
  // No token / stale session → 401 so clients can sign out and re-login;
  // 403 is reserved for authenticated actors lacking a capability.
  if (!actor) throw new Unauthorized();
  return actor;
}

export const agentSessionRouter = defineRouter(agentSessionContract, {
  list: async ({ query, request }) => {
    if (!actorOf(request).can(caps.read)) throw new Forbidden();
    const { items, total } = await controller.findMany(query);
    return { status: 200, body: { items, page: query.page, pageSize: query.pageSize, total } };
  },
  get: async ({ params, request }) => {
    if (!actorOf(request).can(caps.read)) throw new Forbidden();
    const row = await controller.findById(params.id);
    if (!row) throw new NotFound('agentSession', params.id);
    return { status: 200, body: row };
  },

  create: async ({ body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.create)) throw new Forbidden();
    return { status: 201, body: await controller.create(body, actor) };
  },
  update: async ({ params, body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.update)) throw new Forbidden();
    const row = await controller.update(params.id, body, actor);
    if (!row) throw new NotFound('agentSession', params.id);
    return { status: 200, body: row };
  },
  remove: async ({ params, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.delete)) throw new Forbidden();
    const removed = await controller.remove(params.id, actor);
    if (!removed) throw new NotFound('agentSession', params.id);
    return { status: 204, body: undefined };
  },

  // ---- console ----
  live: async ({ request }) => {
    if (!actorOf(request).can(caps.read)) throw new Forbidden();
    return { status: 200, body: await controller.live() };
  },
  start: async ({ body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.start)) throw new Forbidden();
    const result = await controller.start(body, actor);
    if (!result) throw new NotFound('project', body.project_id);
    if ('error' in result) throw new Conflict(result.error);
    return { status: 201, body: result };
  },
  board: async ({ request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.read)) throw new Forbidden();
    return { status: 200, body: await controller.board(actor) };
  },
  seen: async ({ params, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.read)) throw new Forbidden();
    const result = await controller.seen(params.id, actor);
    if (!result) throw new NotFound('agentSession', params.id);
    return { status: 200, body: result };
  },
  park: async ({ params, body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.park)) throw new Forbidden();
    const item = await controller.park(params.id, body, actor);
    if (!item) throw new NotFound('agentSession', params.id);
    return { status: 201, body: item };
  },
  parkedDone: async ({ params, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.park)) throw new Forbidden();
    const item = await controller.parkedDone(params.id, actor);
    if (!item) throw new NotFound('parkedItem', params.id);
    return { status: 200, body: item };
  },
  end: async ({ params, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.end)) throw new Forbidden();
    const row = await controller.end(params.id, actor);
    if (!row) throw new NotFound('agentSession', params.id);
    return { status: 200, body: row };
  },
  decide: async ({ params, body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.approve)) throw new Forbidden();
    const result = await controller.decide(params.id, body, actor);
    if (!result) throw new NotFound('approval', params.id);
    if ('error' in result) throw new Conflict(result.error);
    return { status: 200, body: result };
  },
  askWork: async ({ body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.start)) throw new Forbidden();
    const result = await controller.askWork(body, actor);
    if (!result) throw new NotFound('project', body.project_id);
    if ('error' in result) throw new Conflict(result.error);
    return { status: 201, body: result };
  },
  decideWork: async ({ params, body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.approve)) throw new Forbidden();
    const result = await controller.decideWork(params.id, body, actor);
    if (!result) throw new NotFound('workRequest', params.id);
    if ('error' in result) throw new Conflict(result.error);
    return { status: 200, body: result };
  },
  planDeploy: async ({ body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.approve)) throw new Forbidden();
    const result = await controller.planDeploy(body);
    if (!result) throw new NotFound('deployTarget', body.target_id);
    if ('error' in result) throw new Conflict(result.error);
    return { status: 200, body: result };
  },
  askDeploy: async ({ body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.approve)) throw new Forbidden();
    const result = await controller.askDeploy(body, actor);
    if (!result) throw new NotFound('deployTarget', body.target_id);
    if ('error' in result) throw new Conflict(result.error);
    return { status: 201, body: result };
  },
  decideDeploy: async ({ params, body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.approve)) throw new Forbidden();
    const result = await controller.decideDeploy(params.id, body, actor);
    if (!result) throw new NotFound('deployment', params.id);
    if ('error' in result) throw new Conflict(result.error);
    return { status: 200, body: result };
  },
  decideProposal: async ({ params, body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.approve)) throw new Forbidden();
    const result = await controller.decideProposal(params.id, body, actor);
    if (!result) throw new NotFound('partProposal', params.id);
    if ('error' in result) throw new Conflict(result.error);
    return { status: 200, body: result };
  },
  decideAccess: async ({ params, body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.approve)) throw new Forbidden();
    const result = await controller.decideAccess(params.id, body, actor);
    if (!result) throw new NotFound('accessRequest', params.id);
    if ('error' in result) throw new Conflict(result.error);
    return { status: 200, body: result };
  },
  archive: async ({ params, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.end)) throw new Forbidden();
    const row = await controller.archive(params.id, actor);
    if (!row) throw new NotFound('agentSession', params.id);
    if ('error' in row) throw new Conflict(row.error);
    return { status: 200, body: row };
  },
  timeline: async ({ params, query, request }) => {
    if (!actorOf(request).can(caps.read)) throw new Forbidden();
    const timeline = await controller.timeline(params.id, query.limit);
    if (!timeline) throw new NotFound('agentSession', params.id);
    return { status: 200, body: timeline };
  },
  send: async ({ params, body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.message)) throw new Forbidden();
    const result = await controller.send(params.id, body.text, actor);
    if (!result) throw new NotFound('agentSession', params.id);
    return { status: 200, body: { how: result.how } };
  },
});
