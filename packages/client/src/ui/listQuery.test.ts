import { describe, it, expect } from 'vitest';
import { nextSort, type ListQuery } from './listQuery.js';

const base: ListQuery = { page: 3, pageSize: 25, sortBy: 'createdAt', sortDir: 'desc' };

describe('nextSort', () => {
  it('flips direction when the active column is clicked again', () => {
    expect(nextSort(base, 'createdAt')).toMatchObject({ sortBy: 'createdAt', sortDir: 'asc' });
    expect(nextSort({ ...base, sortDir: 'asc' }, 'createdAt')).toMatchObject({ sortDir: 'desc' });
  });

  it('sorts a newly clicked column ascending', () => {
    expect(nextSort(base, 'email')).toMatchObject({ sortBy: 'email', sortDir: 'asc' });
  });

  it('always returns to page 1', () => {
    expect(nextSort(base, 'email').page).toBe(1);
    expect(nextSort(base, 'createdAt').page).toBe(1);
  });
});
