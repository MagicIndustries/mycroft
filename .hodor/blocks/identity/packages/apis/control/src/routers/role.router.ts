import { defineRouter, requestContext, Forbidden, NotFound, Unauthorized } from '@hodor/core';
import { roleContract } from '@app/shared/role/role.contract.js';
import { roleCapabilities } from '@app/shared/role/role.capabilities.js';
import { reservedCapabilityKeys } from '@app/shared/capabilityReserved.js';
import { capabilityGroups } from '@app/shared/capabilities.gen.js';
import { roleController as controller } from '@app/domain/role/role.controller.js';

// Reads gate on role:read; writes require a SUPERUSER ('*') — checked here
// for a fast 403 and re-checked in the role service (the real enforcement),
// so no grantable capability can unlock role editing.

function actorOf(request: Parameters<typeof requestContext>[0]) {
  const { actor } = requestContext(request);
  if (!actor) throw new Unauthorized();
  return actor;
}

export const roleRouter = defineRouter(roleContract, {
  list: async ({ query, request }) => {
    if (!actorOf(request).can(roleCapabilities.read)) throw new Forbidden();
    const { items, total } = await controller.findMany(query);
    return { status: 200, body: { items, page: query.page, pageSize: query.pageSize, total } };
  },
  listCapabilities: async ({ request }) => {
    if (!actorOf(request).can(roleCapabilities.read)) throw new Forbidden();
    return { status: 200, body: { groups: [...capabilityGroups] } };
  },
  unheldCapabilities: async ({ request }) => {
    // role:read, deliberately — see the contract. Seeing the gap and being
    // able to close it are different permissions on purpose.
    if (!actorOf(request).can(roleCapabilities.read)) throw new Forbidden();
    // Both sources: `reserved: true` on the action (core >= 3.13.0, the
    // better home, where the fact cannot outlive the action) and the app's
    // own list, kept as a fallback. A key named in both is listed once.
    return { status: 200, body: await controller.unheldCapabilities(reservedCapabilityKeys) };
  },
  create: async ({ body, request }) => {
    const actor = actorOf(request);
    if (!actor.can('*')) throw new Forbidden();
    return { status: 201, body: await controller.create(body, actor) };
  },
  update: async ({ params, body, request }) => {
    const actor = actorOf(request);
    if (!actor.can('*')) throw new Forbidden();
    const row = await controller.update(params.id, body, actor);
    if (!row) throw new NotFound('role', params.id);
    return { status: 200, body: row };
  },
  remove: async ({ params, request }) => {
    const actor = actorOf(request);
    if (!actor.can('*')) throw new Forbidden();
    await controller.remove(params.id, actor);
    return { status: 204, body: undefined };
  },
});
