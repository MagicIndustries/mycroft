// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AuditStrip } from './AuditStrip.js';
import { DeletedRecordPanel } from './DeletedRecordPanel.js';

afterEach(cleanup);

describe('AuditStrip', () => {
  it('prints each moment it was given', () => {
    render(
      <AuditStrip
        entries={[
          { label: 'Created', at: new Date(2026, 0, 2, 3, 4) },
          { label: 'Updated', at: new Date(2026, 1, 3, 5, 6) },
        ]}
      />,
    );
    expect(screen.getByText('2026-01-02 03:04')).toBeTruthy();
    expect(screen.getByText('2026-02-03 05:06')).toBeTruthy();
  });

  it('drops an entry with no moment rather than printing an empty one', () => {
    render(
      <AuditStrip
        entries={[
          { label: 'Created', at: new Date(2026, 0, 2, 3, 4) },
          { label: 'Deleted', at: null },
        ]}
      />,
    );
    expect(screen.queryByText(/Deleted/)).toBeNull();
  });

  it('renders nothing at all when no entry has a moment', () => {
    const { container } = render(<AuditStrip entries={[{ label: 'Created', at: null }]} />);
    expect(container.firstChild).toBeNull();
  });

  // The seam ticket section 3 fills with a UserChip. Until then an actor is
  // still identified, as a plain id, rather than silently dropped.
  it('uses renderUser for an actor when it is given one', () => {
    render(
      <AuditStrip
        entries={[{ label: 'Created', at: new Date(2026, 0, 2, 3, 4), userId: 7 }]}
        renderUser={(id) => <span data-testid="chip">user {id}</span>}
      />,
    );
    expect(screen.getByTestId('chip').textContent).toBe('user 7');
  });

  it('falls back to the plain id when it is not', () => {
    render(
      <AuditStrip entries={[{ label: 'Created', at: new Date(2026, 0, 2, 3, 4), userId: 7 }]} />,
    );
    expect(screen.getByText(/\b7\b/)).toBeTruthy();
  });

  it('prefers an explicit `by` when there is no user id', () => {
    render(
      <AuditStrip
        entries={[{ label: 'Created', at: new Date(2026, 0, 2, 3, 4), by: <b>the importer</b> }]}
      />,
    );
    expect(screen.getByText('the importer')).toBeTruthy();
  });
});

describe('DeletedRecordPanel', () => {
  it('says what restoring will do before offering the button', () => {
    render(
      <DeletedRecordPanel
        description="Restoring puts this post back in the list."
        actionLabel="Restore post"
        onRestore={() => {}}
      />,
    );
    expect(screen.getByText('Restoring puts this post back in the list.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Restore post/ })).toBeTruthy();
  });

  it('calls its handler once', () => {
    const onRestore = vi.fn();
    render(<DeletedRecordPanel description="d" actionLabel="Restore" onRestore={onRestore} />);
    fireEvent.click(screen.getByRole('button', { name: /Restore/ }));
    expect(onRestore).toHaveBeenCalledTimes(1);
  });

  it('refuses a second press while one is in flight', () => {
    const onRestore = vi.fn();
    render(
      <DeletedRecordPanel description="d" actionLabel="Restore" onRestore={onRestore} pending />,
    );
    const button = screen.getByRole('button', { name: /Restore/ });
    // Plain DOM assertion, not toBeDisabled(): this app has no jest-dom.
    expect(button.hasAttribute('disabled')).toBe(true);
    fireEvent.click(button);
    expect(onRestore).not.toHaveBeenCalled();
  });
});
