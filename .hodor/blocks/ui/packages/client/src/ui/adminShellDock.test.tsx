// @vitest-environment jsdom
//
// A panel that stays beside the page (registry
// .scratch/app-shell-components/07): an assistant chat, an activity panel, a
// record inspector. It has to narrow the page rather than cover it, keep its
// own scroll, and survive navigation — so it lives in the shell, as a sibling
// of <main>, and the app decides whether it shows.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router';
import type { ComponentProps } from 'react';
import { AdminShell } from './AdminShell.js';
import { useAdminNav } from './adminNav.store.js';

type ShellProps = ComponentProps<typeof AdminShell>;

afterEach(() => {
  cleanup();
  useAdminNav.getState().setCollapsed(false);
});

function shell(props: Partial<ShellProps> = {}) {
  return render(
    <MemoryRouter initialEntries={['/posts']}>
      <AdminShell items={[{ to: '/posts', label: 'Posts' }]} {...props}>
        <Routes>
          <Route path="/posts" element={<Link to="/pages">go to pages</Link>} />
          <Route path="/pages" element={<p>pages screen</p>} />
        </Routes>
      </AdminShell>
    </MemoryRouter>,
  );
}

describe('AdminShell — no dock', () => {
  it('renders no complementary landmark at all', () => {
    shell();
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('keeps the body row exactly the rail and <main>, as before', () => {
    const { container } = shell();
    const main = container.querySelector('main');
    expect(main?.parentElement?.children).toHaveLength(2);
  });
});

describe('AdminShell — with a dock', () => {
  const dock = { label: 'Assistant', content: <p>chat history</p> };

  it('renders the dock as a named landmark', () => {
    shell({ dock });
    const aside = screen.getByRole('complementary', { name: 'Assistant' });
    expect(aside.textContent).toContain('chat history');
  });

  it('puts it BESIDE <main>, not inside it, so the page narrows instead of being covered', () => {
    const { container } = shell({ dock });
    const main = container.querySelector('main') as HTMLElement;
    const aside = screen.getByRole('complementary', { name: 'Assistant' });
    expect(main.contains(aside)).toBe(false);
    expect(main.nextElementSibling).toBe(aside);
  });

  it('gives it its own scroller', () => {
    shell({ dock });
    expect(screen.getByRole('complementary').className).toContain('overflow-y-auto');
  });

  it('survives navigation, because it lives in the shell rather than a route', () => {
    shell({ dock });
    const before = screen.getByRole('complementary');
    fireEvent.click(screen.getByText('go to pages'));
    expect(screen.getByText('pages screen')).toBeTruthy();
    expect(screen.getByRole('complementary')).toBe(before);
  });

  it('renders nothing when the app passes undefined to hide it', () => {
    shell({ dock: undefined });
    expect(screen.queryByRole('complementary')).toBeNull();
  });
});
