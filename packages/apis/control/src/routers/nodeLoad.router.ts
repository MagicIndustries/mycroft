import { defineRouter, requestContext, Forbidden, NotFound, Unauthorized } from '@hodor/core';
import { nodeLoadContract } from '@app/shared/nodeLoad/nodeLoad.contract.js';
import { nodeLoadCapabilities as caps } from '@app/shared/nodeLoad/nodeLoad.capabilities.js';
import { nodeLoadController as controller } from '@app/domain/nodeLoad/nodeLoad.controller.js';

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

export const nodeLoadRouter = defineRouter(nodeLoadContract, {
  list: async ({ query, request }) => {
    if (!actorOf(request).can(caps.read)) throw new Forbidden();
    const { items, total } = await controller.findMany(query);
    return { status: 200, body: { items, page: query.page, pageSize: query.pageSize, total } };
  },
  get: async ({ params, request }) => {
    if (!actorOf(request).can(caps.read)) throw new Forbidden();
    const row = await controller.findById(params.id);
    if (!row) throw new NotFound('nodeLoad', params.id);
    return { status: 200, body: row };
  },
});
