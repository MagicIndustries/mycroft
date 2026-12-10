import { describe, it, expect, vi } from 'vitest';

vi.mock('./projectFolder.repository.js', () => ({
  projectFolderRepository: {
    create: vi.fn(async (data: object, actor: { id: number }) => ({
      id: 1,
      ...data,
      createdBy: actor.id,
      updatedBy: actor.id,
    })),
  },
}));
vi.mock('#events', () => ({ events: { emit: vi.fn() } }));

import { projectFolderService } from './projectFolder.service.js';

const actor = { id: 42, can: () => true };

describe('projectFolderService', () => {
  it('stamps the acting user on create via the repository', async () => {
    const row = await projectFolderService.create({} as never, actor);
    expect((row as { createdBy: number }).createdBy).toBe(42);
  });
});
