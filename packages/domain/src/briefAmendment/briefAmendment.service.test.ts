import { describe, it, expect, vi } from 'vitest';

vi.mock('./briefAmendment.repository.js', () => ({
  briefAmendmentRepository: {
    create: vi.fn(async (data: object, actor: { id: number }) => ({
      id: 1,
      ...data,
      createdBy: actor.id,
      updatedBy: actor.id,
    })),
  },
}));
vi.mock('#events', () => ({ events: { emit: vi.fn() } }));

import { briefAmendmentService } from './briefAmendment.service.js';

const actor = { id: 42, can: () => true };

describe('briefAmendmentService', () => {
  it('stamps the acting user on create via the repository', async () => {
    const row = await briefAmendmentService.create({} as never, actor);
    expect((row as { createdBy: number }).createdBy).toBe(42);
  });
});
