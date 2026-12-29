import { describe, it, expect, vi } from 'vitest';

vi.mock('./coreTurn.repository.js', () => ({
  coreTurnRepository: {
    create: vi.fn(async (data: object, actor: { id: number }) => ({
      id: 1,
      ...data,
      createdBy: actor.id,
      updatedBy: actor.id,
    })),
  },
}));
vi.mock('#events', () => ({ events: { emit: vi.fn() } }));

import { coreTurnService } from './coreTurn.service.js';

const actor = { id: 42, can: () => true };

describe('coreTurnService', () => {
  it('stamps the acting user on create via the repository', async () => {
    const row = await coreTurnService.create({} as never, actor);
    expect((row as { createdBy: number }).createdBy).toBe(42);
  });
});
