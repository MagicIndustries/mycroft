import { defineRouter, requestContext, Forbidden, NotFound, Unauthorized } from '@hodor/core';
import { threadContract } from '@app/shared/thread/thread.contract.js';
import { threadCapabilities as caps } from '@app/shared/thread/thread.capabilities.js';
import { threadController as controller } from '@app/domain/thread/thread.controller.js';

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

export const threadRouter = defineRouter(threadContract, {
  list: async ({ query, request }) => {
    if (!actorOf(request).can(caps.read)) throw new Forbidden();
    const { items, total } = await controller.findMany(query);
    return { status: 200, body: { items, page: query.page, pageSize: query.pageSize, total } };
  },
  get: async ({ params, request }) => {
    if (!actorOf(request).can(caps.read)) throw new Forbidden();
    const row = await controller.findById(params.id);
    if (!row) throw new NotFound('thread', params.id);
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
    if (!row) throw new NotFound('thread', params.id);
    return { status: 200, body: row };
  },
  remove: async ({ params, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.delete)) throw new Forbidden();
    const removed = await controller.remove(params.id, actor);
    if (!removed) throw new NotFound('thread', params.id);
    return { status: 204, body: undefined };
  },

  // ---- console ----
  overview: async ({ request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.read)) throw new Forbidden();
    return { status: 200, body: await controller.overview(actor) };
  },
  transcript: async ({ query, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.read)) throw new Forbidden();
    const result = await controller.transcript(query.thread_id, actor);
    if (!result) throw new NotFound('thread', query.thread_id ?? 0);
    return { status: 200, body: result };
  },
  say: async ({ body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.say)) throw new Forbidden();
    return { status: 200, body: await controller.say(body, actor) };
  },
  suggest: async ({ body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.say)) throw new Forbidden();
    return { status: 200, body: await controller.suggest(body, actor) };
  },
  takeNudge: async ({ body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.say)) throw new Forbidden();
    return { status: 200, body: await controller.takeNudge(body.id, actor) };
  },
  dropNudge: async ({ body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.say)) throw new Forbidden();
    return { status: 200, body: await controller.dropNudge(body.id, actor) };
  },
  arrange: async ({ body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.say)) throw new Forbidden();
    return { status: 200, body: await controller.arrange(body.pinned, actor) };
  },
  seen: async ({ body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.say)) throw new Forbidden();
    return { status: 200, body: await controller.seen(body.ids, actor) };
  },
  plan: async ({ query, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.read)) throw new Forbidden();
    return { status: 200, body: { plan: await controller.plan(query.thread_id) } };
  },
  kept: async ({ request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.read)) throw new Forbidden();
    return { status: 200, body: await controller.kept() };
  },
  settleKept: async ({ body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.say)) throw new Forbidden();
    return { status: 200, body: await controller.settleKept(body, actor) };
  },
  settleNotice: async ({ body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.say)) throw new Forbidden();
    return { status: 200, body: await controller.settleNotice(body, actor) };
  },
  core: async ({ query, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.read)) throw new Forbidden();
    return { status: 200, body: await controller.core(query.thread_id) };
  },
  outputs: async ({ query, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.read)) throw new Forbidden();
    return { status: 200, body: await controller.outputs(query.thread_id) };
  },
  file: async ({ query, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.read)) throw new Forbidden();
    const file = await controller.file(query.path, query.thread_id ?? null);
    if (!file) throw new NotFound('file', query.path);
    return { status: 200, body: file };
  },
  // Opening a file acts on the machine, so it asks for what typing does.
  openFile: async ({ body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.say)) throw new Forbidden();
    return { status: 200, body: await controller.openFile(body) };
  },
  answerQuestion: async ({ params, body, request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.say)) throw new Forbidden();
    const answered = await controller.answerQuestion(params.id, body, actor);
    if (!answered) throw new NotFound('question', params.id);
    return { status: 200, body: answered };
  },
  tree: async ({ request }) => {
    const actor = actorOf(request);
    if (!actor.can(caps.read)) throw new Forbidden();
    return { status: 200, body: await controller.tree(actor) };
  },
  treeCommands: async ({ query, request }) => {
    if (!actorOf(request).can(caps.read)) throw new Forbidden();
    return { status: 200, body: await controller.treeCommands(query.node) };
  },
});
