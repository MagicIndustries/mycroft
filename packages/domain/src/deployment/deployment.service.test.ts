import { describe, it, expect, vi } from 'vitest';

vi.mock('./deployment.repository.js', () => ({
  deploymentRepository: {
    create: vi.fn(async (data: object, actor: { id: number }) => ({
      id: 1,
      ...data,
      createdBy: actor.id,
      updatedBy: actor.id,
    })),
  },
}));
vi.mock('#events', () => ({ events: { emit: vi.fn() } }));

import { deploymentService } from './deployment.service.js';

const actor = { id: 42, can: () => true };

describe('deploymentService', () => {
  it('stamps the acting user on create via the repository', async () => {
    const row = await deploymentService.create({} as never, actor);
    expect((row as { createdBy: number }).createdBy).toBe(42);
  });
});
