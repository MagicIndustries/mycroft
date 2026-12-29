import { beforeEach, describe, expect, it, vi } from 'vitest';

const session = { id: 5, title: 'core-main', project_id: 21 };
const targets = [
  {
    id: 1,
    name: 'core-test',
    project_id: 21,
    environment_id: 2,
    adapter: 'script',
    settings: {},
    playbook_id: null,
    notes: null,
  },
  {
    id: 2,
    name: 'core-prod',
    project_id: 21,
    environment_id: 4,
    adapter: 'script',
    settings: {},
    playbook_id: null,
    notes: null,
  },
  {
    id: 3,
    name: 'other',
    project_id: 9,
    environment_id: 2,
    adapter: 'script',
    settings: {},
    playbook_id: null,
    notes: null,
  },
];
let rows: Record<string, unknown>[] = [];
const told: string[] = [];

vi.mock('#providers', () => ({
  alerts: { send: vi.fn() },
  deployments: {
    // No plan can be made, so a deployment that starts ends at once, failed, without running anything.
    plan: vi.fn(() => ({ error: 'no plan in this test' })),
    run: vi.fn(),
  },
}));
vi.mock('../agentSession/agentSession.service.js', () => ({
  agentSessionService: {
    resolveLive: vi.fn(async (ref: string) => (ref === 'abc' ? session : undefined)),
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
vi.mock('../deployTarget/deployTarget.service.js', () => ({
  deployTargetService: {
    findAll: vi.fn(async () => targets),
    findById: vi.fn(async (id: number) => targets.find((t) => t.id === id)),
  },
}));
vi.mock('../deployment/deployment.service.js', () => ({
  deploymentService: {
    findOpen: vi.fn(async () =>
      rows.filter((r) => ['held', 'queued', 'running'].includes(r['state'] as string)),
    ),
    findById: vi.fn(async (id: number) => rows.find((r) => r['id'] === id)),
    create: vi.fn(async (data: Record<string, unknown>) => {
      const row = { id: rows.length + 1, ...data };
      rows.push(row);
      return row;
    }),
    update: vi.fn(async (id: number, patch: object) =>
      Object.assign(rows.find((r) => r['id'] === id) ?? {}, patch),
    ),
  },
}));
vi.mock('../environment/environment.service.js', () => ({
  environmentService: {
    findById: vi.fn(async (id: number) => ({
      id,
      name: id === 4 ? 'production' : 'test',
      needsApproval: id === 4,
    })),
  },
}));
vi.mock('../instructionPart/instructionPart.service.js', () => ({
  instructionPartService: { findById: vi.fn() },
}));
vi.mock('../project/project.service.js', () => ({
  projectService: { findById: vi.fn(async (id: number) => ({ id, organisation_id: 1 })) },
}));
vi.mock('../projectFolder/projectFolder.service.js', () => ({
  projectFolderService: { findForProject: vi.fn(async () => []) },
}));
vi.mock('../secret/secret.service.js', () => ({
  secretService: { findAll: vi.fn(async () => []), reveal: vi.fn() },
}));

import { deploymentsService } from './deployments.service.js';

const operator = { id: 2, can: () => true };
const ask = (target: string) =>
  deploymentsService.ask({ from: 'abc', target, ref: 'main', reason: 'because' });
const settled = () => new Promise((resolve) => setTimeout(resolve, 20));

beforeEach(() => {
  rows = [];
  told.length = 0;
});

describe('a session asking for a deployment', () => {
  it('is held when the environment needs approval, and nothing starts', async () => {
    const answer = await ask('core-prod');
    expect(answer?.ok).toBe(true);
    expect(rows[0]).toMatchObject({ target_id: 2, state: 'held', fromSession_id: 5 });
    await settled();
    expect(rows[0]?.['state']).toBe('held');
  });

  it('starts at once where the environment does not', async () => {
    await ask('core-test');
    expect(rows[0]?.['decidedAt']).toBeInstanceOf(Date);
    await settled();
    // It ran as far as it could here: no plan, so it ended failed and said so.
    expect(rows[0]?.['state']).toBe('failed');
    expect(told[0]).toContain('failed');
  });

  it('cannot reach another project’s target', async () => {
    expect((await ask('other'))?.ok).toBe(false);
    expect(rows).toHaveLength(0);
  });

  it('joins one already waiting for the same target and ref, since it deploys the same thing', async () => {
    await ask('core-prod');
    const second = await ask('core-prod');
    expect(second?.ok).toBe(true);
    expect(second?.text).toContain('joined it');
    expect(rows).toHaveLength(1);
  });

  it('is told when the operator declines, and a decided one cannot be decided again', async () => {
    await ask('core-prod');
    expect(await deploymentsService.decide(1, { decision: 'deny' }, operator)).toEqual({
      id: 1,
      status: 'declined',
    });
    expect(told[0]).toContain('declined');
    expect(await deploymentsService.decide(1, { decision: 'allow' }, operator)).toHaveProperty(
      'error',
    );
  });
});
