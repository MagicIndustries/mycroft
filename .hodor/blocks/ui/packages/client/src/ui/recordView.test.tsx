// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { ReactNode } from 'react';
import {
  Empty,
  IdChip,
  Pill,
  RecordView,
  Section,
  StatusRow,
  Tabs,
  ViewField,
  ViewFieldGrid,
  formatWhen,
} from './RecordView.js';

afterEach(cleanup);

function inRouter(node: ReactNode) {
  return render(<MemoryRouter>{node}</MemoryRouter>);
}

describe('RecordView', () => {
  it('renders the back link, the title and its extras', () => {
    inRouter(
      <RecordView backTo="/posts" backLabel="Posts" title="Hello" titleExtras={<IdChip>42</IdChip>}>
        <p>body</p>
      </RecordView>,
    );
    const back = screen.getByRole('link', { name: /Posts/ });
    expect(back.getAttribute('href')).toBe('/posts');
    expect(screen.getByRole('heading', { name: 'Hello' })).toBeTruthy();
    expect(screen.getByText('42')).toBeTruthy();
    expect(screen.getByText('body')).toBeTruthy();
  });

  it('omits the slots it is not given', () => {
    const { container } = inRouter(
      <RecordView backTo="/posts" backLabel="Posts" title="Hello">
        <p>body</p>
      </RecordView>,
    );
    // actions is the only slot wrapped in its own element; absent means no wrapper.
    expect(container.querySelectorAll('.shrink-0.items-center')).toHaveLength(0);
  });

  it('renders a banner ahead of everything else when given one', () => {
    const { container } = inRouter(
      <RecordView backTo="/p" backLabel="P" title="T" banner={<div data-testid="banner" />}>
        <p>body</p>
      </RecordView>,
    );
    const section = container.querySelector('section');
    expect(section?.firstElementChild?.getAttribute('data-testid')).toBe('banner');
  });
});

describe('Tabs', () => {
  it('marks the active tab selected and reports a change', () => {
    const onChange = vi.fn();
    render(
      <Tabs
        items={[
          { key: 'detail', label: 'Detail' },
          { key: 'history', label: 'History', badge: 3 },
        ]}
        active="detail"
        onChange={onChange}
      />,
    );
    expect(screen.getByRole('tab', { name: 'Detail' }).getAttribute('aria-selected')).toBe('true');
    const history = screen.getByRole('tab', { name: /History/ });
    expect(history.getAttribute('aria-selected')).toBe('false');
    expect(screen.getByText('3')).toBeTruthy();
    fireEvent.click(history);
    expect(onChange).toHaveBeenCalledWith('history');
  });

  it('hides a zero or empty badge rather than printing it', () => {
    render(<Tabs items={[{ key: 'a', label: 'A', badge: 0 }]} active="a" onChange={() => {}} />);
    expect(screen.queryByText('0')).toBeNull();
  });
});

describe('ViewField', () => {
  it('pairs a label with its value', () => {
    render(
      <ViewFieldGrid>
        <ViewField label="Title">Hello</ViewField>
      </ViewFieldGrid>,
    );
    expect(screen.getByText('Title')).toBeTruthy();
    expect(screen.getByText('Hello')).toBeTruthy();
  });

  it('sets a monospace value apart, for things a human copies', () => {
    render(
      <ViewField label="Key" mono>
        abc123
      </ViewField>,
    );
    expect(screen.getByText('abc123').className).toContain('font-mono');
  });

  it('says "Not set" rather than leaving a value blank', () => {
    render(
      <ViewField label="Summary">
        <Empty />
      </ViewField>,
    );
    expect(screen.getByText('Not set')).toBeTruthy();
  });
});

describe('StatusRow', () => {
  it('reads yes or no, toned to match', () => {
    const { container: yes } = render(<StatusRow label="In use" value={true} />);
    expect(yes.textContent).toContain('Yes');
    expect(yes.querySelector('span.rounded-full')?.className).toContain('success');
    cleanup();
    const { container: no } = render(<StatusRow label="In use" value={false} />);
    expect(no.textContent).toContain('No');
    expect(no.querySelector('span.rounded-full')?.className).toContain('muted');
  });
});

describe('Section and Pill', () => {
  it('gives a section its heading and an aside', () => {
    render(
      <Section title="Details" aside={<span>aside</span>}>
        inner
      </Section>,
    );
    expect(screen.getByRole('heading', { name: 'Details' })).toBeTruthy();
    expect(screen.getByText('aside')).toBeTruthy();
    expect(screen.getByText('inner')).toBeTruthy();
  });

  it('carries a distinct class per tone', () => {
    const { container } = render(<Pill tone="destructive">Gone</Pill>);
    expect(container.firstElementChild?.className).toContain('destructive');
  });
});

describe('formatWhen', () => {
  it('renders a local YYYY-MM-DD HH:MM, zero-padded', () => {
    expect(formatWhen(new Date(2026, 8, 13, 4, 7))).toBe('2026-09-13 04:07');
  });

  it('is empty for a missing moment, so a caller can fall back', () => {
    expect(formatWhen(null)).toBe('');
    expect(formatWhen(undefined)).toBe('');
  });
});
