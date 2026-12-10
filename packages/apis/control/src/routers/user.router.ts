import { defineRouter, requestContext, Forbidden, NotFound, Unauthorized } from '@hodor/core';
import { userContract } from '@app/shared/user/user.contract.js';
import { userCapabilities as caps } from '@app/shared/user/user.capabilities.js';
import { userController as controller } from '@app/domain/user/user.controller.js';

// The per-surface contract implementation: permission checks and response
// shaping live HERE (per-API rules); workflows live in the domain controller.
// hodor sync wires this file into routers.gen.ts automatically.

function actorOf(request: Parameters<typeof requestContext>[0]) {
  const { actor } = requestContext(request);
  if (!actor) throw new Unauthorized();
  return actor;
}

export const userRouter = defineRouter(userContract, {
  list: async ({ query, request }) => {
    if (!actorOf(request).can(caps.read)) throw new Forbidden();
    const { items, total } = await controller.findMany(query);
    return { status: 200, body: { items, page: query.page, pageSize: query.pageSize, total } };
  },
  get: async ({ params, request }) => {
    if (!actorOf(request).can(caps.read)) throw new Forbidden();
    const row = await controller.findById(params.id);
    if (!row) throw new NotFound('user', params.id);
    return { status: 200, body: row };
  },
  card: async ({ params, request }) => {
    // Signed in is the whole gate — no capability — so the card can name the
    // person behind a record for anyone who can see the record. Only the id
    // and email leave, never the rest of the row.
    actorOf(request);
    const row = await controller.findById(params.id);
    if (!row) throw new NotFound('user', params.id);
    return { status: 200, body: { id: row.id, email: row.email } };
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
    if (!row) throw new NotFound('user', params.id);
    return { status: 200, body: row };
  },
  roles: async ({ params, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.read)) throw new Forbidden();
    const held = await controller.rolesFor(params.id);
    return { status: 200, body: held.map((r) => ({ id: r.id, name: r.name })) };
  },
  assignRole: async ({ params, body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps['assign-role'])) throw new Forbidden();
    const row = await controller.assignRole(params.id, body.role_id, body.held, actor);
    if (!row) throw new NotFound('user', params.id);
    return { status: 200, body: row };
  },
  remove: async ({ params, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.delete)) throw new Forbidden();
    const removed = await controller.remove(params.id, actor);
    if (!removed) throw new NotFound('user', params.id);
    return { status: 204, body: undefined };
  },
});
