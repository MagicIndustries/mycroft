import { defineRouter, requestContext, Forbidden, NotFound, Unauthorized } from '@hodor/core';
import { decisionContract } from '@app/shared/decision/decision.contract.js';
import { decisionCapabilities as caps } from '@app/shared/decision/decision.capabilities.js';
import { decisionController as controller } from '@app/domain/decision/decision.controller.js';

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

export const decisionRouter = defineRouter(decisionContract, {
  list: async ({ query, request }) => {
    if (!actorOf(request).can(caps.read)) throw new Forbidden();
    const { items, total } = await controller.findMany(query);
    return { status: 200, body: { items, page: query.page, pageSize: query.pageSize, total } };
  },
  views: async ({ request }) => {
    if (!actorOf(request).can(caps.read)) throw new Forbidden();
    return { status: 200, body: { items: await controller.views() } };
  },
  collect: async ({ body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.create)) throw new Forbidden();
    const result = await controller.collect(body.project_id, actor);
    if (!result) throw new NotFound('project', body.project_id);
    return { status: 200, body: result };
  },
  get: async ({ params, request }) => {
    if (!actorOf(request).can(caps.read)) throw new Forbidden();
    const row = await controller.findById(params.id);
    if (!row) throw new NotFound('decision', params.id);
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
    if (!row) throw new NotFound('decision', params.id);
    return { status: 200, body: row };
  },
  remove: async ({ params, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.delete)) throw new Forbidden();
    const removed = await controller.remove(params.id, actor);
    if (!removed) throw new NotFound('decision', params.id);
    return { status: 204, body: undefined };
  },
});
