// @vitest-environment jsdom
import type { ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useLiveInvalidate } from './useLiveInvalidate.js';

// The shared socket is the seam under test — every assertion here is about
// what the hook does to it (subscribe/on/off/unsubscribe), so it is stubbed
// rather than opening a real WebSocket.
const handlers = new Map<string, () => void>();
const live = {
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  on: vi.fn((name: string, handler: () => void) => {
    handlers.set(name, handler);
    return () => handlers.delete(name);
  }),
  close: vi.fn(),
};

vi.mock('../socket.js', () => ({ socket: () => live }));

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);

const EVENTS = ['thing.changed', 'thing.finished'];
const KEYS = [['things'], ['things', 7]];

beforeEach(() => {
  handlers.clear();
  client = new QueryClient();
  vi.clearAllMocks();
});

afterEach(cleanup);

describe('useLiveInvalidate', () => {
  it('subscribes to the channel and listens for every named event', () => {
    renderHook(() => useLiveInvalidate('thing:7', EVENTS, KEYS), { wrapper });
    expect(live.subscribe).toHaveBeenCalledWith('thing:7');
    expect([...handlers.keys()]).toEqual(EVENTS);
  });

  it('invalidates every query key when an event arrives', () => {
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    renderHook(() => useLiveInvalidate('thing:7', EVENTS, KEYS), { wrapper });

    handlers.get('thing.changed')?.();

    expect(invalidate).toHaveBeenCalledTimes(2);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['things'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['things', 7] });
  });

  it('skips subscribe for an unscoped event but still listens', () => {
    renderHook(() => useLiveInvalidate(null, EVENTS, KEYS), { wrapper });
    expect(live.subscribe).not.toHaveBeenCalled();
    expect([...handlers.keys()]).toEqual(EVENTS);
  });

  it('drops its listeners and leaves the channel on unmount', () => {
    const view = renderHook(() => useLiveInvalidate('thing:7', EVENTS, KEYS), { wrapper });
    view.unmount();
    expect(handlers.size).toBe(0);
    expect(live.unsubscribe).toHaveBeenCalledWith('thing:7');
  });

  it('leaves the old channel and joins the new one when the channel changes', () => {
    const view = renderHook(({ channel }) => useLiveInvalidate(channel, EVENTS, KEYS), {
      wrapper,
      initialProps: { channel: 'thing:7' as string | null },
    });

    view.rerender({ channel: 'thing:8' });

    expect(live.unsubscribe).toHaveBeenCalledWith('thing:7');
    expect(live.subscribe).toHaveBeenCalledWith('thing:8');
  });

  it('does not unsubscribe on unmount when there was no channel', () => {
    const view = renderHook(() => useLiveInvalidate(null, EVENTS, KEYS), { wrapper });
    view.unmount();
    expect(live.unsubscribe).not.toHaveBeenCalled();
  });
});
