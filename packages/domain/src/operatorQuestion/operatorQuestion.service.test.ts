import { describe, it, expect, vi } from 'vitest';

vi.mock('./operatorQuestion.repository.js', () => ({
  operatorQuestionRepository: {
    create: vi.fn(async (data: object, actor: { id: number }) => ({
      id: 1,
      ...data,
      createdBy: actor.id,
      updatedBy: actor.id,
    })),
  },
}));
vi.mock('#events', () => ({ events: { emit: vi.fn() } }));

import { operatorQuestionService } from './operatorQuestion.service.js';

const actor = { id: 42, can: () => true };

describe('operatorQuestionService', () => {
  it('stamps the acting user on create via the repository', async () => {
    const row = await operatorQuestionService.create({} as never, actor);
    expect((row as { createdBy: number }).createdBy).toBe(42);
  });
});
