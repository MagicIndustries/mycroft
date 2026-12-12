import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, unknown> & { id: number; state: string };
const requests: Row[] = [];
const told: { session: number; text: string }[] = [];
const started: { project_id: number; title: string }[] = [];
const alerted: { kind: string; title: string }[] = [];
let startFails: string | null = null;

const projects = [
  { id: 1, name: 'core', requestsNeedApproval: true, alertsOnRequests: true },
  { id: 2, name: 'hodor', requestsNeedApproval: true, alertsOnRequests: true },
  { id: 3, name: 'registry', requestsNeedApproval: false, alertsOnRequests: false },
];
const sessions = [
  { id: 5, title: 'core-a1', externalId: 'ext-5', project_id: 1 },
  { id: 6, title: 'hodor-request-1', externalId: 'ext-6', project_id: 2 },
  { id: 7, title: 'hodor-other', externalId: 'ext-7', project_id: 2 },
];

vi.mock('#providers', () => ({
  alerts: { send: vi.fn(async (a: { kind: string; title: string }) => void alerted.push(a)) },
}));
vi.mock('../auth/auth.service.js', () => ({
  authService: { seedSystem: vi.fn(async () => ({ user_id: 2 })) },
}));
vi.mock('../agentSession/agentSession.service.js', () => ({
  agentSessionService: {
    resolveLive: vi.fn(async (ref: string) => sessions.find((s) => s.externalId === ref)),
    findById: vi.fn(async (id: number) => sessions.find((s) => s.id === id)),
    announce: vi.fn(),
  },
}));
vi.mock('../project/project.service.js', () => ({
  projectService: {
    findAll: vi.fn(async () => projects),
    findById: vi.fn(async (id: number) => projects.find((p) => p.id === id)),
  },
}));
vi.mock('../workRequest/workRequest.service.js', () => ({
  workRequestService: {
    create: vi.fn(async (data: Record<string, unknown>) => {
      const row = { id: requests.length + 1, ...data } as Row;
      requests.push(row);
      return row;
    }),
    findById: vi.fn(async (id: number) => requests.find((r) => r.id === id)),
    findHeld: vi.fn(async () => requests.filter((r) => r.state === 'held')),
    update: vi.fn(async (id: number, patch: Record<string, unknown>) => {
      const row = requests.find((r) => r.id === id);
      if (row) Object.assign(row, patch);
      return row;
    }),
  },
}));
vi.mock('../bridge/bridge.service.js', () => ({
  bridgeService: {
    start: vi.fn(async (input: { project_id: number; title: string }) => {
      if (startFails) return { error: startFails };
      started.push({ project_id: input.project_id, title: input.title });
      return { title: input.title, model: 'default', reason: null };
    }),
    sendFromOperator: vi.fn(
      async (session: number, text: string) => void told.push({ session, text }),
    ),
  },
}));

import { workRequestsService as service } from './workRequests.service.js';

const actor = { id: 9, can: () => true };
const ask = (project: string) =>
  service.ask({ from: 'ext-5', project, title: 'Add a retire action', body: 'Please.' });

beforeEach(() => {
  requests.length = 0;
  told.length = 0;
  started.length = 0;
  alerted.length = 0;
  startFails = null;
});

describe('asking another project for work', () => {
  it('holds the request when the project wants a yes first, and alerts the operator', async () => {
    const answer = await ask('hodor');
    expect(answer?.ok).toBe(true);
    expect(requests[0]).toMatchObject({ state: 'held', toProject_id: 2, fromSession_id: 5 });
    expect(started).toHaveLength(0);
    expect(alerted).toEqual([expect.objectContaining({ kind: 'work' })]);
  });

  it('starts a session at once for a project that does work on request, without an alert it turned off', async () => {
    await ask('registry');
    expect(requests[0]?.state).toBe('working');
    expect(started).toEqual([{ project_id: 3, title: 'registry-request-1' }]);
    expect(alerted).toHaveLength(0);
  });

  it('will not take a request for the asker’s own project, or for one it does not know', async () => {
    expect((await ask('core'))?.ok).toBe(false);
    expect((await ask('nowhere'))?.ok).toBe(false);
    expect(requests).toHaveLength(0);
  });

  it('tells the asker when no session could be started, and why', async () => {
    startFails = 'Workspace not trusted.';
    const answer = await ask('registry');
    expect(answer?.ok).toBe(false);
    expect(requests[0]?.state).toBe('failed');
    expect(told[0]).toMatchObject({
      session: 5,
      text: expect.stringContaining('Workspace not trusted.'),
    });
  });
});

describe('the operator’s answer', () => {
  it('starts the work when allowed, and cannot be given twice', async () => {
    await ask('hodor');
    expect(await service.decide(1, { decision: 'allow' }, actor)).toEqual({
      id: 1,
      status: 'working',
    });
    expect(started).toEqual([{ project_id: 2, title: 'hodor-request-1' }]);
    expect(await service.decide(1, { decision: 'deny' }, actor)).toEqual({
      error: 'That request has already been decided.',
    });
  });

  it('tells the asker when declined, with the reason given', async () => {
    await ask('hodor');
    await service.decide(1, { decision: 'deny', message: 'Not this week.' }, actor);
    expect(requests[0]?.state).toBe('declined');
    expect(told[0]?.text).toContain('was declined');
    expect(told[0]?.text).toContain('Not this week.');
  });
});

describe('finishing a request', () => {
  it('takes the result only from the session started for it, and passes it to the asker', async () => {
    await ask('hodor');
    await service.decide(1, { decision: 'allow' }, actor);
    const wrong = await service.finish({ from: 'ext-7', id: 1, result: 'done' });
    expect(wrong).toEqual({ ok: false, text: 'That request was not given to this session.' });
    const right = await service.finish({ from: 'ext-6', id: 1, result: 'Released as 3.70.0.' });
    expect(right?.ok).toBe(true);
    expect(requests[0]).toMatchObject({
      state: 'done',
      result: 'Released as 3.70.0.',
      toSession_id: 6,
    });
    expect(told.at(-1)).toMatchObject({
      session: 5,
      text: expect.stringContaining('Released as 3.70.0.'),
    });
    expect((await service.finish({ from: 'ext-6', id: 1, result: 'again' }))?.ok).toBe(false);
  });

  it('records a failure the worker reports', async () => {
    await ask('hodor');
    await service.decide(1, { decision: 'allow' }, actor);
    await service.finish({ from: 'ext-6', id: 1, result: 'It would break the API.', failed: true });
    expect(requests[0]?.state).toBe('failed');
    expect(told.at(-1)?.text).toContain('could not be done');
  });
});

describe('a request made by the operator', () => {
  it('is not held, and has no asking session to tell', async () => {
    const answer = await service.askAsOperator({ project_id: 2, title: 't', body: 'b' }, actor);
    expect(answer).toEqual({ id: 1, status: 'working' });
    expect(requests[0]).toMatchObject({ fromSession_id: null });
    expect(told).toHaveLength(0);
  });
});
