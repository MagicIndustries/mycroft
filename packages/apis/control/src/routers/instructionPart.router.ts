import {
  Conflict,
  defineRouter,
  requestContext,
  Forbidden,
  NotFound,
  Unauthorized,
} from '@hodor/core';
import { instructionPartContract } from '@app/shared/instructionPart/instructionPart.contract.js';
import { instructionPartCapabilities as caps } from '@app/shared/instructionPart/instructionPart.capabilities.js';
import { instructionPartController as controller } from '@app/domain/instructionPart/instructionPart.controller.js';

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

export const instructionPartRouter = defineRouter(instructionPartContract, {
  list: async ({ query, request }) => {
    if (!actorOf(request).can(caps.read)) throw new Forbidden();
    const { items, total } = await controller.findMany(query);
    return { status: 200, body: { items, page: query.page, pageSize: query.pageSize, total } };
  },
  get: async ({ params, request }) => {
    if (!actorOf(request).can(caps.read)) throw new Forbidden();
    const row = await controller.findById(params.id);
    if (!row) throw new NotFound('instructionPart', params.id);
    return { status: 200, body: row };
  },

  create: async ({ body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.create)) throw new Forbidden();
    const row = await controller.create(body, actor);
    if ('error' in row) throw new Conflict(row.error);
    return { status: 201, body: row };
  },
  update: async ({ params, body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.update)) throw new Forbidden();
    const row = await controller.update(params.id, body, actor);
    if (!row) throw new NotFound('instructionPart', params.id);
    if ('error' in row) throw new Conflict(row.error);
    return { status: 200, body: row };
  },
  retire: async ({ params, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.delete)) throw new Forbidden();
    const row = await controller.retire(params.id, actor);
    if (!row) throw new NotFound('instructionPart', params.id);
    return { status: 200, body: row };
  },
  remove: async ({ params, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.delete)) throw new Forbidden();
    const removed = await controller.remove(params.id, actor);
    if (!removed) throw new NotFound('instructionPart', params.id);
    return { status: 204, body: undefined };
  },
});
