// @vitest-environment jsdom
//
// Popover host generalisation (registry .scratch/popover-host-as-style, see
// hodor-blog fix/block-followups). The host originally only rendered as an
// unstyled `<span className>` — fine for a badge, but not for the gantt board
// this pattern was upstreamed FROM: a milestone needs `style={{ left }}` and
// a bar needs to host as `<li>` with `left/width/top` inline. These tests
// pin the two additions (`as`, `style`) and guard every existing behaviour.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Popover } from './Popover.js';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Popover host', () => {
  it('defaults to a <span> host and still composes className as before', () => {
    const { container } = render(
      <Popover content="card" className="probe-root">
        chip
      </Popover>,
    );
    const host = container.firstElementChild as HTMLElement;
    expect(host.tagName.toLowerCase()).toBe('span');
    expect(host.classList.contains('relative')).toBe(true);
    expect(host.classList.contains('inline-block')).toBe(true);
    expect(host.classList.contains('probe-root')).toBe(true);
  });

  it('renders an <li> host when as="li"', () => {
    const { container } = render(
      <ul>
        <Popover as="li" content="card">
          bar
        </Popover>
      </ul>,
    );
    const host = container.querySelector('li');
    expect(host).not.toBeNull();
    expect(host?.textContent).toContain('bar');
  });

  it('applies the style prop to the host element', () => {
    const { container } = render(
      <Popover content="card" style={{ left: '42%' }}>
        milestone
      </Popover>,
    );
    const host = container.firstElementChild as HTMLElement;
    expect(host.style.left).toBe('42%');
  });

  it('merges style with as="li" for the bar case', () => {
    const { container } = render(
      <ul>
        <Popover as="li" content="card" style={{ left: '10%', width: '20%' }}>
          bar
        </Popover>
      </ul>,
    );
    const host = container.querySelector('li') as HTMLLIElement;
    expect(host.style.left).toBe('10%');
    expect(host.style.width).toBe('20%');
  });
});

describe('Popover open/close grace (regression)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('opens on hover/focus and shows the card', () => {
    render(<Popover content="card content">chip</Popover>);
    const host = screen.getByText('chip').closest('span') as HTMLElement;
    expect(host.getAttribute('data-open')).toBeNull();
    act(() => {
      fireEvent.mouseEnter(host);
    });
    expect(host.getAttribute('data-open')).toBe('');
  });

  it('stays open through the ~300ms grace period, then closes', () => {
    render(<Popover content="card content">chip</Popover>);
    const host = screen.getByText('chip').closest('span') as HTMLElement;
    act(() => {
      fireEvent.mouseEnter(host);
    });
    expect(host.getAttribute('data-open')).toBe('');

    act(() => {
      fireEvent.mouseLeave(host);
      vi.advanceTimersByTime(200);
    });
    // still within the grace window
    expect(host.getAttribute('data-open')).toBe('');

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(host.getAttribute('data-open')).toBeNull();
  });

  it('re-entering during the grace period cancels the close', () => {
    render(<Popover content="card content">chip</Popover>);
    const host = screen.getByText('chip').closest('span') as HTMLElement;
    act(() => {
      fireEvent.mouseEnter(host);
      fireEvent.mouseLeave(host);
      vi.advanceTimersByTime(200);
      fireEvent.mouseEnter(host);
      vi.advanceTimersByTime(200);
    });
    expect(host.getAttribute('data-open')).toBe('');
  });
});
