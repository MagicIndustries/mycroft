import { describe, it, expect, vi } from 'vitest';

vi.mock('./workItem.repository.js', () => ({
  workItemRepository: {
    create: vi.fn(async (data: object, actor: { id: number }) => ({
      id: 1,
      ...data,
      createdBy: actor.id,
      updatedBy: actor.id,
    })),
  },
}));
vi.mock('#events', () => ({ events: { emit: vi.fn() } }));

import { workItemService } from './workItem.service.js';

const actor = { id: 42, can: () => true };

describe('workItemService', () => {
  it('stamps the acting user on create via the repository', async () => {
    const row = await workItemService.create({} as never, actor);
    expect((row as { createdBy: number }).createdBy).toBe(42);
  });
});
