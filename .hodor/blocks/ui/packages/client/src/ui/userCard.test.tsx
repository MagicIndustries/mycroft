// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { AuditStrip } from './AuditStrip.js';
import { UserCard, UserChip, initialsOf } from './UserCard.js';

afterEach(cleanup);

describe('initialsOf', () => {
  it('reads an email by its local part', () => {
    expect(initialsOf('ada.lovelace@example.com')).toBe('AL');
    expect(initialsOf('ada@example.com')).toBe('AD');
  });

  it('takes the first letter of the first two words of a name', () => {
    expect(initialsOf('Grace Brewster Hopper')).toBe('GB');
  });

  it('never returns an empty glyph', () => {
    expect(initialsOf('')).toBe('?');
    expect(initialsOf('@example.com')).toBe('?');
  });
});

describe('UserCard', () => {
  it('does not repeat an email that is already the name', () => {
    render(<UserCard person={{ name: 'ada@example.com', email: 'ada@example.com' }} />);
    expect(screen.getAllByText('ada@example.com')).toHaveLength(1);
  });

  it('shows the email under a real name', () => {
    render(<UserCard person={{ name: 'Ada Lovelace', email: 'ada@example.com' }} />);
    expect(screen.getByText('Ada Lovelace')).toBeTruthy();
    expect(screen.getByText('ada@example.com')).toBeTruthy();
  });

  it('links to the person only when given somewhere to go', () => {
    const { rerender } = render(
      <MemoryRouter>
        <UserCard person={{ name: 'Ada' }} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('link')).toBeNull();
    rerender(
      <MemoryRouter>
        <UserCard person={{ name: 'Ada' }} href="/users/7" />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Open' }).getAttribute('href')).toBe('/users/7');
  });

  it('uses the avatar URL when there is one, initials otherwise', () => {
    const { container, rerender } = render(<UserCard person={{ name: 'Ada Lovelace' }} />);
    expect(screen.getByText('AL')).toBeTruthy();
    rerender(<UserCard person={{ name: 'Ada Lovelace', avatarUrl: '/a.png' }} />);
    expect(screen.queryByText('AL')).toBeNull();
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/a.png');
  });
});

describe('UserChip', () => {
  it('is plain fallback text without a person — nothing to open', () => {
    render(<UserChip person={null} fallback="User #7" />);
    expect(screen.getByText('User #7')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('names the person and opens their card on focus', () => {
    render(<UserChip person={{ name: 'ada@example.com' }} fallback="User #7" />);
    const chip = screen.getByRole('button', { name: 'ada@example.com' });
    // The popover keeps its card mounted and fades it, so "open" is the
    // host's data-open, not the dialog's presence.
    const host = chip.parentElement as HTMLElement;
    expect(host.hasAttribute('data-open')).toBe(false);
    fireEvent.focus(chip);
    expect(host.hasAttribute('data-open')).toBe(true);
    expect(screen.getByRole('dialog').textContent).toContain('ada@example.com');
  });

  it('fills AuditStrip renderUser in place of the raw id', () => {
    render(
      <AuditStrip
        entries={[{ label: 'Updated', at: new Date(2026, 0, 2), userId: 7 }]}
        renderUser={(id) => <UserChip person={{ name: 'ada@example.com' }} fallback={`#${id}`} />}
      />,
    );
    expect(screen.getByRole('button', { name: 'ada@example.com' })).toBeTruthy();
    expect(screen.queryByText('#7')).toBeNull();
  });
});
