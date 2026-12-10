// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { VersionBanner, VersionHistory, diffSnapshots, type VersionLike } from './Versions.js';

afterEach(cleanup);

const at = '2026-10-01T09:00:00.000Z';
const v = (
  version: number,
  event: VersionLike['event'],
  snapshot: Record<string, unknown>,
): VersionLike => ({ id: version, version, event, snapshot, createdAt: at, createdBy: 2 });

// Newest first, as the endpoint returns them.
const history: VersionLike[] = [
  v(3, 'updated', { id: 1, title: 'Third', status: 'published', updatedAt: 'c' }),
  v(2, 'updated', { id: 1, title: 'Second', status: 'draft', updatedAt: 'b' }),
  v(1, 'created', { id: 1, title: 'First', status: 'draft', updatedAt: 'a' }),
];

describe('diffSnapshots', () => {
  it('lists the fields whose value changed', () => {
    expect(diffSnapshots({ a: 1, b: 'x' }, { a: 2, b: 'x' })).toEqual([
      { field: 'a', before: 1, after: 2 },
    ]);
  });

  it('ignores the columns every write touches', () => {
    expect(diffSnapshots({ title: 'a', updatedAt: '1' }, { title: 'a', updatedAt: '2' })).toEqual(
      [],
    );
  });

  it('reads a field added or dropped between versions as a change from or to nothing', () => {
    expect(diffSnapshots({ old: 1 }, { added: 2 })).toEqual([
      { field: 'old', before: 1, after: null },
      { field: 'added', before: null, after: 2 },
    ]);
  });

  it('has nothing to compare for a first version', () => {
    expect(diffSnapshots(undefined, { title: 'a' })).toEqual([]);
  });

  it('compares structured values by content, not identity', () => {
    expect(diffSnapshots({ tags: ['a'] }, { tags: ['a'] })).toEqual([]);
  });
});

describe('VersionHistory', () => {
  it('shows each version against the one before it', () => {
    render(<VersionHistory versions={history} fieldLabel={(f) => f.toUpperCase()} />);
    const v3 = screen.getByRole('list', { name: 'Changes in version 3' });
    expect(within(v3).getByText('TITLE')).toBeTruthy();
    expect(v3.textContent).toContain('Second → Third');
    expect(v3.textContent).toContain('draft → published');
    // updatedAt moved on every version and is not a change worth showing.
    expect(v3.textContent).not.toContain('updatedAt');
    expect(screen.getByRole('list', { name: 'Changes in version 2' }).textContent).toContain(
      'First → Second',
    );
  });

  it('marks the newest as current and offers to view only the older ones', () => {
    const onView = vi.fn();
    render(<VersionHistory versions={history} onView={onView} />);
    expect(screen.getByText('Current')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'View version 3' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'View version 1' }));
    expect(onView).toHaveBeenCalledWith(history[2]);
  });

  it('names who made each version through renderUser', () => {
    render(<VersionHistory versions={history} renderUser={(id) => <b>person {id}</b>} />);
    expect(screen.getAllByText('person 2')).toHaveLength(3);
  });

  it('says where history starts when the oldest kept version is an update', () => {
    // A model versioned after it was created: its first version is an edit.
    render(<VersionHistory versions={[history[0] as VersionLike, history[1] as VersionLike]} />);
    expect(screen.getByText(/History starts here/)).toBeTruthy();
    expect(screen.queryByText('No visible field changed.')).toBeNull();
  });

  it('explains an empty history rather than rendering nothing', () => {
    render(<VersionHistory versions={[]} />);
    expect(screen.getByText(/No history yet/)).toBeTruthy();
  });
});

describe('VersionBanner', () => {
  it('says which version is on screen and goes back to the current one', () => {
    const onBack = vi.fn();
    render(<VersionBanner version={history[2] as VersionLike} onBack={onBack} />);
    expect(screen.getByRole('status').textContent).toContain('Viewing version 1');
    fireEvent.click(screen.getByRole('button', { name: 'Back to current' }));
    expect(onBack).toHaveBeenCalled();
  });
});
