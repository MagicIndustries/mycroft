import { describe, it, expect, vi } from 'vitest';

vi.mock('./nodeLoad.repository.js', () => ({
  nodeLoadRepository: {
    create: vi.fn(async (data: object, actor: { id: number }) => ({
      id: 1,
      ...data,
      createdBy: actor.id,
      updatedBy: actor.id,
    })),
  },
}));
vi.mock('#events', () => ({ events: { emit: vi.fn() } }));

import { nodeLoadService } from './nodeLoad.service.js';

const actor = { id: 42, can: () => true };

describe('nodeLoadService', () => {
  it('stamps the acting user on create via the repository', async () => {
    const row = await nodeLoadService.create({} as never, actor);
    expect((row as { createdBy: number }).createdBy).toBe(42);
  });
});
