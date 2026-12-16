import { describe, it, expect, vi } from 'vitest';

vi.mock('./orchestratorAction.repository.js', () => ({
  orchestratorActionRepository: {
    create: vi.fn(async (data: object, actor: { id: number }) => ({
      id: 1,
      ...data,
      createdBy: actor.id,
      updatedBy: actor.id,
    })),
  },
}));
vi.mock('#events', () => ({ events: { emit: vi.fn() } }));

import { orchestratorActionService } from './orchestratorAction.service.js';

const actor = { id: 42, can: () => true };

describe('orchestratorActionService', () => {
  it('stamps the acting user on create via the repository', async () => {
    const row = await orchestratorActionService.create({} as never, actor);
    expect((row as { createdBy: number }).createdBy).toBe(42);
  });
});
