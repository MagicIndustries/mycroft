import { describe, it, expect, vi } from 'vitest';

vi.mock('./term.repository.js', () => ({
  termRepository: {
    create: vi.fn(async (data: object, actor: { id: number }) => ({
      id: 1,
      ...data,
      createdBy: actor.id,
      updatedBy: actor.id,
    })),
  },
}));
vi.mock('#events', () => ({ events: { emit: vi.fn() } }));

import { termService } from './term.service.js';

const actor = { id: 42, can: () => true };

describe('termService', () => {
  it('stamps the acting user on create via the repository', async () => {
    const row = await termService.create({} as never, actor);
    expect((row as { createdBy: number }).createdBy).toBe(42);
  });
});
