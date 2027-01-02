import { beforeEach, describe, expect, it, vi } from 'vitest';

const session: {
  id: number;
  externalId: string;
  title: string;
  cwd: string;
  project_id: number;
  thread_id: number | null;
} = { id: 5, externalId: 'abc', title: 's', cwd: process.cwd(), project_id: 1, thread_id: null };
// Thread 20 is worked as two pieces, in threads 21 and 22; session 4 worked 21, session 9 works 90.
const threadRows = [
  { id: 20, kind: 'work', parent_id: null },
  { id: 21, kind: 'item', parent_id: 20 },
  { id: 22, kind: 'item', parent_id: 20 },
  { id: 90, kind: 'item', parent_id: 80 },
];
const sessionThreads = new Map([
  [4, 21],
  [9, 90],
]);
const secretRows = [
  {
    id: 1,
    name: 'cio-read',
    service_id: 1,
    level: 'read',
    environment_id: null,
    description: null,
    project_id: null,
    organisation_id: 1,
    retiredAt: null,
  },
  {
    id: 2,
    name: 'personal',
    service_id: 2,
    level: 'read',
    environment_id: null,
    description: null,
    project_id: null,
    organisation_id: 2,
    retiredAt: null,
  },
  {
    id: 3,
    name: 'other-project',
    service_id: 2,
    level: 'read',
    environment_id: null,
    description: null,
    project_id: 9,
    organisation_id: null,
    retiredAt: null,
  },
];
let grants: { secret_id: number; session_id: number }[] = [];
let requests: Record<string, unknown>[] = [];
const reveal = vi.fn();

const alerted: { kind: string; title: string }[] = [];
vi.mock('#providers', () => ({
  alerts: {
    send: vi.fn(async (alert: { kind: string; title: string }) => void alerted.push(alert)),
  },
}));
vi.mock('../agentSession/agentSession.service.js', () => ({
  agentSessionService: {
    resolveLive: vi.fn(async (ref: string) => (ref === 'abc' ? session : undefined)),
    announce: vi.fn(),
    findForThreads: vi.fn(async (ids: number[]) =>
      [...sessionThreads].filter(([, t]) => ids.includes(t)).map(([id]) => ({ id })),
    ),
  },
}));
vi.mock('../thread/thread.service.js', () => ({
  threadService: {
    findById: vi.fn(async (id: number) => threadRows.find((t) => t.id === id)),
    findChildren: vi.fn(async (id: number) => threadRows.filter((t) => t.parent_id === id)),
  },
}));
vi.mock('../auth/auth.service.js', () => ({
  authService: { seedSystem: vi.fn(async () => ({ user_id: 1 })) },
}));
vi.mock('../project/project.service.js', () => ({
  projectService: { findById: vi.fn(async () => ({ id: 1, organisation_id: 1 })) },
  retiredAt: null,
}));
vi.mock('../service/service.service.js', () => ({
  serviceService: {
    names: vi.fn(
      async () =>
        new Map([
          [1, 'customer.io'],
          [2, 'x'],
        ]),
    ),
    nameOf: vi.fn(async (id: number) => (id === 1 ? 'customer.io' : 'x')),
  },
}));
vi.mock('../environment/environment.service.js', () => ({
  environmentService: {
    names: vi.fn(async () => new Map<number, string>()),
    nameOf: vi.fn(async () => null),
  },
}));
vi.mock('../secret/secret.service.js', () => ({
  secretService: {
    findAll: vi.fn(async () => secretRows),
    findById: vi.fn(async (id: number) => secretRows.find((s) => s.id === id)),
    reveal: (...args: unknown[]) => reveal(...args),
  },
}));
vi.mock('../secretGrant/secretGrant.service.js', () => ({
  secretGrantService: {
    findLive: vi.fn(async (secret_id: number, session_id: number) =>
      grants.find((g) => g.secret_id === secret_id && g.session_id === session_id),
    ),
    findLiveAmong: vi.fn(async (secret_id: number, session_ids: number[]) =>
      grants.find((g) => g.secret_id === secret_id && session_ids.includes(g.session_id)),
    ),
    give: vi.fn(async (grant: { secret_id: number; session_id: number }) => grants.push(grant)),
  },
}));
vi.mock('../accessRequest/accessRequest.service.js', () => ({
  accessRequestService: {
    findPending: vi.fn(async () => requests.filter((r) => r['status'] === 'pending')),
    findById: vi.fn(async (id: number) => requests.find((r) => r['id'] === id)),
    create: vi.fn(async (data: Record<string, unknown>) => {
      const row = { id: requests.length + 1, createdAt: new Date(), ...data };
      requests.push(row);
      return row;
    }),
    update: vi.fn(async (id: number, patch: Record<string, unknown>) =>
      Object.assign(requests.find((r) => r['id'] === id) ?? {}, patch),
    ),
  },
}));

import { redact, secretAccessService } from './secretAccess.service.js';

const actor = { id: 42, can: () => true };

describe('secretAccessService', () => {
  beforeEach(() => {
    grants = [];
    requests = [];
    reveal.mockReset();
    session.thread_id = null;
  });

  it('lets a worker use what was allowed for an earlier worker of the same thread', async () => {
    session.thread_id = 22;
    grants.push({ secret_id: 1, session_id: 4 });
    const asked = await secretAccessService.ask({ from: 'abc', secret: 'cio-read', reason: 'r' });
    expect(asked?.text).toMatch(/already hold/);
    expect(requests).toHaveLength(0);
    // Written down as its own, so the use is checked against a grant it holds.
    expect(grants).toContainEqual(expect.objectContaining({ secret_id: 1, session_id: 5 }));
  });

  it('carries nothing over from another thread, or to a session that is no worker', async () => {
    grants.push({ secret_id: 1, session_id: 9 }, { secret_id: 1, session_id: 4 });
    session.thread_id = 22;
    grants.splice(1, 1);
    expect((await secretAccessService.list('abc'))?.[0]?.granted).toBe(false);
    grants.push({ secret_id: 1, session_id: 4 });
    session.thread_id = 20;
    expect((await secretAccessService.list('abc'))?.[0]?.granted).toBe(false);
    expect(grants.some((g) => g.session_id === 5)).toBe(false);
  });

  it("shows a session only its own project's and organisation's secrets", async () => {
    const list = await secretAccessService.list('abc');
    expect(list?.map((item) => item.secret)).toEqual(['cio-read']);
    expect(list?.[0]?.granted).toBe(false);
  });

  it('records a request once, however often it is asked', async () => {
    alerted.length = 0;
    await secretAccessService.ask({ from: 'abc', secret: 'cio-read', reason: 'check a campaign' });
    await secretAccessService.ask({ from: 'abc', secret: 'cio-read', reason: 'check a campaign' });
    expect(requests).toHaveLength(1);
    // The operator is alerted once: when the request is first recorded.
    expect(alerted.filter((a) => a.kind === 'access')).toHaveLength(1);
    expect((await secretAccessService.pending())[0]).toMatchObject({
      session_id: 5,
      secret: 'cio-read',
      reason: 'check a campaign',
    });
  });

  it('will not take a request for a secret outside the project', async () => {
    const answer = await secretAccessService.ask({ from: 'abc', secret: 'personal', reason: 'x' });
    expect(answer?.ok).toBe(false);
    expect(requests).toHaveLength(0);
  });

  it('gives a grant when allowed, and none when denied', async () => {
    await secretAccessService.ask({ from: 'abc', secret: 'cio-read', reason: 'r' });
    const denied = await secretAccessService.decide(
      1,
      { decision: 'deny', message: 'Not now.' },
      actor,
    );
    expect(denied).toMatchObject({ status: 'denied', told: expect.stringContaining('Not now.') });
    expect(grants).toHaveLength(0);
    expect(await secretAccessService.decide(1, { decision: 'allow' }, actor)).toEqual({
      error: 'That was already answered.',
    });

    await secretAccessService.ask({ from: 'abc', secret: 'cio-read', reason: 'r' });
    expect(await secretAccessService.decide(2, { decision: 'allow' }, actor)).toMatchObject({
      status: 'allowed',
      session_id: 5,
    });
    expect(grants).toEqual([{ secret_id: 1, session_id: 5, reason: 'r' }]);
  });

  it('refuses to run with a secret that was not granted', async () => {
    reveal.mockResolvedValue({ error: 'no' });
    const answer = await secretAccessService.run({
      from: 'abc',
      secret: 'cio-read',
      env: 'CIO_KEY',
      command: 'echo hi',
    });
    expect(answer?.ok).toBe(false);
  });

  it('runs the command with the value and hands back output without it', async () => {
    reveal.mockResolvedValue({ value: 's3cr3t-value' });
    const answer = await secretAccessService.run({
      from: 'abc',
      secret: 'cio-read',
      env: 'CIO_KEY',
      command: 'echo "key is $CIO_KEY"; echo "db=${DATABASE_URL:-unset}"',
    });
    expect(answer).toEqual({ ok: true, text: 'key is [secret cio-read]\ndb=unset' });
    expect(reveal).toHaveBeenCalledWith(
      1,
      { session_id: 5, purpose: expect.stringContaining('echo') },
      expect.anything(),
    );
  });

  it('will not carry a secret in a variable the command depends on', async () => {
    const answer = await secretAccessService.run({
      from: 'abc',
      secret: 'cio-read',
      env: 'PATH',
      command: 'ls',
    });
    expect(answer?.ok).toBe(false);
    expect(reveal).not.toHaveBeenCalled();
  });
});

describe('redact', () => {
  it('removes every copy', () => {
    expect(redact('a KEY b KEY', 'KEY', 'n')).toBe('a [secret n] b [secret n]');
  });
});
