import { describe, it, expect, vi } from 'vitest';

vi.mock('./instructionPartVersion.repository.js', () => ({
  instructionPartVersionRepository: {
    create: vi.fn(async (data: object, actor: { id: number }) => ({
      id: 1,
      ...data,
      createdBy: actor.id,
      updatedBy: actor.id,
    })),
  },
}));
vi.mock('#events', () => ({ events: { emit: vi.fn() } }));

import { instructionPartVersionService } from './instructionPartVersion.service.js';

const actor = { id: 42, can: () => true };

describe('instructionPartVersionService', () => {
  it('passes the acting user to the repository on create', async () => {
    const { instructionPartVersionRepository } = await import(
      './instructionPartVersion.repository.js'
    );
    await instructionPartVersionService.create({} as never, actor);
    expect(instructionPartVersionRepository.create).toHaveBeenCalledWith({}, actor);
  });
});
