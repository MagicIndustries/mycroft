import { beforeEach, describe, expect, it, vi } from 'vitest';

const session = { id: 5, title: 'core-main', project_id: 21 };
let parts: Record<string, unknown>[] = [];
let proposals: Record<string, unknown>[] = [];
const told: string[] = [];
const alerted: string[] = [];

vi.mock('#providers', () => ({
  alerts: { send: vi.fn(async (alert: { title: string }) => void alerted.push(alert.title)) },
}));
vi.mock('../agentSession/agentSession.service.js', () => ({
  agentSessionService: {
    resolveLive: vi.fn(async (ref: string) => (ref === 'abc' ? session : undefined)),
    findById: vi.fn(async () => session),
    announce: vi.fn(),
  },
}));
vi.mock('../auth/auth.service.js', () => ({
  authService: { seedSystem: vi.fn(async () => ({ user_id: 1 })) },
}));
vi.mock('../bridge/bridge.service.js', () => ({
  bridgeService: {
    sendFromOperator: vi.fn(async (_to: number, text: string) => void told.push(text)),
  },
}));
vi.mock('../instructionPart/instructionPart.service.js', () => ({
  instructionPartService: {
    findLive: vi.fn(async () => parts),
    revise: vi.fn(async (id: number, patch: { body: string }) => {
      const part = parts.find((p) => p['id'] === id);
      if (!part) return undefined;
      Object.assign(part, { body: patch.body, version: (part['version'] as number) + 1 });
      return part;
    }),
    add: vi.fn(async (data: Record<string, unknown>) => {
      const part = { id: parts.length + 1, version: 1, ...data };
      parts.push(part);
      return part;
    }),
  },
}));
vi.mock('../partProposal/partProposal.service.js', () => ({
  partProposalService: {
    findHeld: vi.fn(async () => proposals.filter((p) => p['state'] === 'held')),
    findById: vi.fn(async (id: number) => proposals.find((p) => p['id'] === id)),
    create: vi.fn(async (data: Record<string, unknown>) => {
      const row = { id: proposals.length + 1, ...data };
      proposals.push(row);
      return row;
    }),
    update: vi.fn(async (id: number, patch: object) =>
      Object.assign(proposals.find((p) => p['id'] === id) ?? {}, patch),
    ),
  },
}));

import { proposalsService } from './proposals.service.js';

const operator = { id: 2, can: () => true };
const change = { from: 'abc', name: 'deploy-core', body: 'new text', note: 'step 3 was wrong' };

beforeEach(() => {
  parts = [
    { id: 1, name: 'deploy-core', title: 'Deploy core', kind: 'playbook', body: 'old', version: 1 },
  ];
  proposals = [];
  told.length = 0;
  alerted.length = 0;
});

describe('a session proposing a change to an instruction part', () => {
  it('changes nothing until the operator says yes', async () => {
    const answer = await proposalsService.propose(change);
    expect(answer?.ok).toBe(true);
    expect(parts[0]?.['body']).toBe('old');
    expect(proposals[0]).toMatchObject({ part_id: 1, state: 'held', fromSession_id: 5 });
    expect(alerted).toHaveLength(1);
  });

  it('writes the next version on a yes, and tells the session', async () => {
    await proposalsService.propose(change);
    const result = await proposalsService.decide(1, { decision: 'allow' }, operator);
    expect(result).toEqual({ id: 1, status: 'accepted' });
    expect(parts[0]).toMatchObject({ body: 'new text', version: 2 });
    expect(told[0]).toContain('accepted');
  });

  it('leaves the part alone on a no, and tells the session why', async () => {
    await proposalsService.propose(change);
    await proposalsService.decide(1, { decision: 'deny', message: 'keep step 3' }, operator);
    expect(parts[0]?.['body']).toBe('old');
    expect(told[0]).toContain('declined');
    expect(told[0]).toContain('keep step 3');
  });

  it('cannot be decided twice', async () => {
    await proposalsService.propose(change);
    await proposalsService.decide(1, { decision: 'deny' }, operator);
    expect(await proposalsService.decide(1, { decision: 'allow' }, operator)).toEqual({
      error: 'That proposal has already been decided.',
    });
    expect(parts[0]?.['body']).toBe('old');
  });

  it('refuses a text the part already has, and a second proposal while one waits', async () => {
    expect((await proposalsService.propose({ ...change, body: 'old' }))?.ok).toBe(false);
    await proposalsService.propose(change);
    expect((await proposalsService.propose({ ...change, body: 'another' }))?.ok).toBe(false);
    expect(proposals).toHaveLength(1);
  });

  it('needs a title and a kind for a part that does not exist, and makes it for the project', async () => {
    const fresh = { ...change, name: 'release-hodor' };
    expect((await proposalsService.propose(fresh))?.ok).toBe(false);
    await proposalsService.propose({ ...fresh, title: 'Release hodor', kind: 'playbook' });
    await proposalsService.decide(1, { decision: 'allow' }, operator);
    expect(parts[1]).toMatchObject({
      name: 'release-hodor',
      kind: 'playbook',
      layer: 'project',
      project_id: 21,
    });
  });

  it('answers nothing for a session that is not live', async () => {
    expect(await proposalsService.propose({ ...change, from: 'nobody' })).toBeNull();
  });
});
