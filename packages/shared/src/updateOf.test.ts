import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ProjectUpdateSchema } from './project/project.schemas.js';
import { updateOf } from './updateOf.js';

describe('a partial update', () => {
  const create = z.object({ name: z.string(), kind: z.enum(['repo', 'area']).default('repo') });
  it('leaves a field that was not sent alone, even one with a default', () => {
    expect(updateOf(create).parse({ name: 'Vulcan' })).toEqual({ name: 'Vulcan' });
    expect(updateOf(create).parse({ kind: 'area' })).toEqual({ kind: 'area' });
  });
  it('still refuses a value the field does not allow', () => {
    expect(updateOf(create).safeParse({ kind: 'other' }).success).toBe(false);
  });
  it('is what a project update uses', () => {
    expect(ProjectUpdateSchema.parse({ description: 'x' })).toEqual({ description: 'x' });
  });
});
