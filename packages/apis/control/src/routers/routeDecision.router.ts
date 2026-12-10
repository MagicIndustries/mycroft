import {
  defineRouter,
  requestContext,
  Conflict,
  Forbidden,
  NotFound,
  Unauthorized,
} from '@hodor/core';
import { routeDecisionContract } from '@app/shared/routeDecision/routeDecision.contract.js';
import { routeDecisionCapabilities as caps } from '@app/shared/routeDecision/routeDecision.capabilities.js';
import { routeDecisionController as controller } from '@app/domain/routeDecision/routeDecision.controller.js';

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

export const routeDecisionRouter = defineRouter(routeDecisionContract, {
  list: async ({ query, request }) => {
    if (!actorOf(request).can(caps.read)) throw new Forbidden();
    const { items, total } = await controller.findMany(query);
    return { status: 200, body: { items, page: query.page, pageSize: query.pageSize, total } };
  },
  get: async ({ params, request }) => {
    if (!actorOf(request).can(caps.read)) throw new Forbidden();
    const row = await controller.findById(params.id);
    if (!row) throw new NotFound('routeDecision', params.id);
    return { status: 200, body: row };
  },

  suggest: async ({ body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.suggest)) throw new Forbidden();
    const result = await controller.suggest(body, actor);
    if (!result) throw new NotFound('project', body.project_id ?? 0);
    if ('error' in result) throw new Conflict(result.error);
    return { status: 201, body: result };
  },
});
