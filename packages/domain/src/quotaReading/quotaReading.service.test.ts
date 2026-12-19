import { describe, it, expect, vi } from 'vitest';

vi.mock('./quotaReading.repository.js', () => ({
  quotaReadingRepository: {
    create: vi.fn(async (data: object, actor: { id: number }) => ({
      id: 1,
      ...data,
      createdBy: actor.id,
      updatedBy: actor.id,
    })),
  },
}));
vi.mock('#events', () => ({ events: { emit: vi.fn() } }));

import { quotaReadingService } from './quotaReading.service.js';

const actor = { id: 42, can: () => true };

describe('quotaReadingService', () => {
  it('stamps the acting user on create via the repository', async () => {
    const row = await quotaReadingService.create({} as never, actor);
    expect((row as { createdBy: number }).createdBy).toBe(42);
  });
});
