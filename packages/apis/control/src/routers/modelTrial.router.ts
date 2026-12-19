import { defineRouter, requestContext, Forbidden, NotFound, Unauthorized } from '@hodor/core';
import { modelTrialContract } from '@app/shared/modelTrial/modelTrial.contract.js';
import { modelTrialCapabilities as caps } from '@app/shared/modelTrial/modelTrial.capabilities.js';
import { modelTrialController as controller } from '@app/domain/modelTrial/modelTrial.controller.js';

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

export const modelTrialRouter = defineRouter(modelTrialContract, {
  run: async ({ body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.create)) throw new Forbidden();
    const result = await controller.startTrial(body.models, actor);
    // A model that is not in the catalogue, or not enabled.
    if ('error' in result) throw new NotFound('model', result.error);
    return { status: 200, body: result };
  },
  view: async ({ query, request }) => {
    if (!actorOf(request).can(caps.read)) throw new Forbidden();
    return { status: 200, body: await controller.trialView(query.run) };
  },
  list: async ({ query, request }) => {
    if (!actorOf(request).can(caps.read)) throw new Forbidden();
    const { items, total } = await controller.findMany(query);
    return { status: 200, body: { items, page: query.page, pageSize: query.pageSize, total } };
  },
  get: async ({ params, request }) => {
    if (!actorOf(request).can(caps.read)) throw new Forbidden();
    const row = await controller.findById(params.id);
    if (!row) throw new NotFound('modelTrial', params.id);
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
    if (!row) throw new NotFound('modelTrial', params.id);
    return { status: 200, body: row };
  },
  remove: async ({ params, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.delete)) throw new Forbidden();
    const removed = await controller.remove(params.id, actor);
    if (!removed) throw new NotFound('modelTrial', params.id);
    return { status: 204, body: undefined };
  },
});
