import { describe, it, expect, vi } from 'vitest';

vi.mock('./sessionInstruction.repository.js', () => ({
  sessionInstructionRepository: {
    create: vi.fn(async (data: object, actor: { id: number }) => ({
      id: 1,
      ...data,
      createdBy: actor.id,
      updatedBy: actor.id,
    })),
  },
}));
vi.mock('#events', () => ({ events: { emit: vi.fn() } }));

import { sessionInstructionService } from './sessionInstruction.service.js';

const actor = { id: 42, can: () => true };

describe('sessionInstructionService', () => {
  it('passes the acting user to the repository on create', async () => {
    const { sessionInstructionRepository } = await import('./sessionInstruction.repository.js');
    await sessionInstructionService.create({} as never, actor);
    expect(sessionInstructionRepository.create).toHaveBeenCalledWith({}, actor);
  });
});
