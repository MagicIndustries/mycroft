import { describe, it, expect, vi } from 'vitest';

vi.mock('./sessionReplacement.repository.js', () => ({
  sessionReplacementRepository: {
    create: vi.fn(async (data: object, actor: { id: number }) => ({
      id: 1,
      ...data,
      createdBy: actor.id,
      updatedBy: actor.id,
    })),
  },
}));
vi.mock('#events', () => ({ events: { emit: vi.fn() } }));

import { sessionReplacementService } from './sessionReplacement.service.js';

const actor = { id: 42, can: () => true };

describe('sessionReplacementService', () => {
  it('stamps the acting user on create via the repository', async () => {
    const row = await sessionReplacementService.create({} as never, actor);
    expect((row as { createdBy: number }).createdBy).toBe(42);
  });
});
