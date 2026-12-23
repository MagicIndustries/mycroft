import { describe, it, expect, vi } from 'vitest';

vi.mock('./planStep.repository.js', () => ({
  planStepRepository: {
    create: vi.fn(async (data: object, actor: { id: number }) => ({
      id: 1,
      ...data,
      createdBy: actor.id,
      updatedBy: actor.id,
    })),
  },
}));
vi.mock('#events', () => ({ events: { emit: vi.fn() } }));

import { planStepService } from './planStep.service.js';

const actor = { id: 42, can: () => true };

describe('planStepService', () => {
  it('stamps the acting user on create via the repository', async () => {
    const row = await planStepService.create({} as never, actor);
    expect((row as { createdBy: number }).createdBy).toBe(42);
  });
});
