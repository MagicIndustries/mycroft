import { timingSafeEqual } from 'node:crypto';
import { defineRouter, NotFound, Unauthorized } from '@hodor/core';
import { bridgeContract } from '@app/shared/bridge/bridge.contract.js';
import { bridgeController as controller } from '@app/domain/bridge/bridge.controller.js';

// Machines call these, not people, so the gate is the node token rather than a
// login: the caller must present MYCROFT_NODE_TOKEN. With no token configured
// every call is refused — the bridge is closed until someone opens it.
function requireNode(request: { headers: Record<string, string | string[] | undefined> }) {
  const expected = process.env['MYCROFT_NODE_TOKEN'] ?? '';
  const given = request.headers['x-mycroft-token'];
  const a = Buffer.from(typeof given === 'string' ? given : '');
  const b = Buffer.from(expected);
  if (b.length === 0 || a.length !== b.length || !timingSafeEqual(a, b)) throw new Unauthorized();
}

export const bridgeRouter = defineRouter(bridgeContract, {
  hook: async ({ params, body, request }) => {
    requireNode(request);
    // Resolves when the session's hook hangs up: a held request (a permission
    // waiting on the console) has then been answered somewhere else.
    const gone = new Promise<void>((resolve) => request.raw.socket.once('close', resolve));
    return { status: 200, body: await controller.hook(params.event, body, gone) };
  },
  send: async ({ body, request }) => {
    requireNode(request);
    const result = await controller.send(body);
    if (!result) throw new NotFound('session', body.to);
    return { status: 200, body: result };
  },
  report: async ({ body, request }) => {
    requireNode(request);
    return { status: 201, body: await controller.report(body) };
  },
  packet: async ({ body, request }) => {
    requireNode(request);
    return { status: 201, body: await controller.packet(body) };
  },
  packetsRead: async ({ body, request }) => {
    requireNode(request);
    const result = await controller.packetsRead(body);
    if (!result) throw new NotFound('thread', String(body.thread_id ?? body.from));
    return { status: 200, body: result };
  },
  note: async ({ body, request }) => {
    requireNode(request);
    if (!(await controller.note(body))) throw new NotFound('session', body.from);
    return { status: 204, body: undefined };
  },
  hello: async ({ body, request }) => {
    requireNode(request);
    controller.hello(body.sessionId);
    return { status: 204, body: undefined };
  },
  accessList: async ({ body, request }) => {
    requireNode(request);
    const items = await controller.accessList(body.from);
    if (!items) throw new NotFound('session', body.from);
    return { status: 200, body: items };
  },
  accessAsk: async ({ body, request }) => {
    requireNode(request);
    const answer = await controller.accessAsk(body);
    if (!answer) throw new NotFound('session', body.from);
    return { status: 200, body: answer };
  },
  accessRun: async ({ body, request }) => {
    requireNode(request);
    const answer = await controller.accessRun(body);
    if (!answer) throw new NotFound('session', body.from);
    return { status: 200, body: answer };
  },
  connections: async ({ body, request }) => {
    requireNode(request);
    const answer = await controller.connections(body.from);
    if (!answer) throw new NotFound('session', body.from);
    return { status: 200, body: answer };
  },
  repoSetup: async ({ body, request }) => {
    requireNode(request);
    const answer = await controller.repoSetup(body.from);
    if (!answer) throw new NotFound('session', body.from);
    return { status: 200, body: answer };
  },
  reposList: async ({ body, request }) => {
    requireNode(request);
    const answer = await controller.reposList(body.from);
    if (!answer) throw new NotFound('session', body.from);
    return { status: 200, body: answer };
  },
  reposBring: async ({ body, request }) => {
    requireNode(request);
    const answer = await controller.reposBring(body.from, body.name);
    if (!answer) throw new NotFound('session', body.from);
    return { status: 200, body: answer };
  },
  splitPropose: async ({ body, request }) => {
    requireNode(request);
    const answer = await controller.splitPropose(body);
    if (!answer) throw new NotFound('session', body.from);
    return { status: 200, body: answer };
  },
  planPropose: async ({ body, request }) => {
    requireNode(request);
    const answer = await controller.planPropose(body);
    if (!answer) throw new NotFound('session', body.from);
    return { status: 200, body: answer };
  },
  planAmend: async ({ body, request }) => {
    requireNode(request);
    const answer = await controller.planAmend(body);
    if (!answer) throw new NotFound('session', body.from);
    return { status: 200, body: answer };
  },
  partsList: async ({ body, request }) => {
    requireNode(request);
    const items = await controller.partsList(body.from);
    if (!items) throw new NotFound('session', body.from);
    return { status: 200, body: items };
  },
  partRead: async ({ body, request }) => {
    requireNode(request);
    const answer = await controller.partRead(body.from, body.name);
    if (!answer) throw new NotFound('session', body.from);
    return { status: 200, body: answer };
  },
  workProjects: async ({ body, request }) => {
    requireNode(request);
    const items = await controller.workProjects(body.from);
    if (!items) throw new NotFound('session', body.from);
    return { status: 200, body: items };
  },
  workAsk: async ({ body, request }) => {
    requireNode(request);
    const answer = await controller.workAsk(body);
    if (!answer) throw new NotFound('session', body.from);
    return { status: 200, body: answer };
  },
  partPropose: async ({ body, request }) => {
    requireNode(request);
    const answer = await controller.partPropose(body);
    if (!answer) throw new NotFound('session', body.from);
    return { status: 200, body: answer };
  },
  deployTargets: async ({ body, request }) => {
    requireNode(request);
    const answer = await controller.deployTargets(body.from);
    if (!answer) throw new NotFound('session', body.from);
    return { status: 200, body: answer };
  },
  deployAsk: async ({ body, request }) => {
    requireNode(request);
    const answer = await controller.deployAsk(body);
    if (!answer) throw new NotFound('session', body.from);
    return { status: 200, body: answer };
  },
  deployStatus: async ({ body, request }) => {
    requireNode(request);
    const answer = await controller.deployStatus(body.from, body.id);
    if (!answer) throw new NotFound('session', body.from);
    return { status: 200, body: answer };
  },
  decisionRecord: async ({ body, request }) => {
    requireNode(request);
    const answer = await controller.decisionRecord(body);
    if (!answer) throw new NotFound('session', body.from);
    return { status: 200, body: answer };
  },
  decisionList: async ({ body, request }) => {
    requireNode(request);
    const answer = await controller.decisionList(body.from);
    if (!answer) throw new NotFound('session', body.from);
    return { status: 200, body: answer };
  },
  conflictReport: async ({ body, request }) => {
    requireNode(request);
    const answer = await controller.conflictReport(body);
    if (!answer) throw new NotFound('session', body.from);
    return { status: 200, body: answer };
  },
  questionAsk: async ({ body, request }) => {
    requireNode(request);
    const answer = await controller.questionAsk(body);
    if (!answer) throw new NotFound('session', body.from);
    return { status: 200, body: answer };
  },
  conflictAsk: async ({ body, request }) => {
    requireNode(request);
    const answer = await controller.conflictAsk(body);
    if (!answer) throw new NotFound('session', body.from);
    return { status: 200, body: answer };
  },
  workFinish: async ({ body, request }) => {
    requireNode(request);
    const answer = await controller.workFinish(body);
    if (!answer) throw new NotFound('session', body.from);
    return { status: 200, body: answer };
  },
  sessions: async ({ request }) => {
    requireNode(request);
    return { status: 200, body: await controller.sessions() };
  },
});
