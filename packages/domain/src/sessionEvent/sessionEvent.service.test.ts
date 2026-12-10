import { describe, it, expect, vi } from 'vitest';

vi.mock('./sessionEvent.repository.js', () => ({
  sessionEventRepository: {
    create: vi.fn(async (data: object, actor: { id: number }) => ({
      id: 1,
      ...data,
      createdBy: actor.id,
      updatedBy: actor.id,
    })),
  },
}));
vi.mock('#events', () => ({ events: { emit: vi.fn() } }));

import { sessionEventService } from './sessionEvent.service.js';

const actor = { id: 42, can: () => true };

describe('sessionEventService', () => {
  it('passes the acting user to the repository on create', async () => {
    const { sessionEventRepository } = await import('./sessionEvent.repository.js');
    await sessionEventService.create({} as never, actor);
    expect(sessionEventRepository.create).toHaveBeenCalledWith({}, actor);
  });
});
