import { describe, it, expect, vi } from 'vitest';

vi.mock('./secretUse.repository.js', () => ({
  secretUseRepository: {
    create: vi.fn(async (data: object, actor: { id: number }) => ({
      id: 1,
      ...data,
      createdBy: actor.id,
      updatedBy: actor.id,
    })),
  },
}));
vi.mock('#events', () => ({ events: { emit: vi.fn() } }));

import { secretUseService } from './secretUse.service.js';

const actor = { id: 42, can: () => true };

describe('secretUseService', () => {
  it('passes the acting user to the repository on create', async () => {
    const { secretUseRepository } = await import('./secretUse.repository.js');
    await secretUseService.create({} as never, actor);
    expect(secretUseRepository.create).toHaveBeenCalledWith({}, actor);
  });
});
