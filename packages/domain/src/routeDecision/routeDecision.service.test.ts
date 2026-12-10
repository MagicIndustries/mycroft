import { describe, it, expect, vi } from 'vitest';

vi.mock('./routeDecision.repository.js', () => ({
  routeDecisionRepository: {
    create: vi.fn(async (data: object, actor: { id: number }) => ({
      id: 1,
      ...data,
      createdBy: actor.id,
      updatedBy: actor.id,
    })),
  },
}));
vi.mock('#events', () => ({ events: { emit: vi.fn() } }));

import { routeDecisionService } from './routeDecision.service.js';

const actor = { id: 42, can: () => true };

describe('routeDecisionService', () => {
  it('passes the acting user to the repository on create', async () => {
    const { routeDecisionRepository } = await import('./routeDecision.repository.js');
    await routeDecisionService.create({} as never, actor);
    expect(routeDecisionRepository.create).toHaveBeenCalledWith({}, actor);
  });
});
