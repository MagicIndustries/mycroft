// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, cleanup, fireEvent } from '@testing-library/react';
import { Toasts, useToastStore, serverMessage } from './Toasts.js';

beforeEach(() => {
  // The mounted-stack counter is module state that only <Toasts /> touches,
  // and cleanup() unmounts every stack, so it self-balances between tests.
  useToastStore.setState({ toasts: [] });
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const add = (message: string, type: 'success' | 'error' | 'info' | 'warning') =>
  act(() => {
    useToastStore.getState().addNotification({ message, type });
  });

// The dev warning is deferred by a microtask, so a test asserting on it has
// to let the queue drain. Fake timers don't fake microtasks.
const flushMicrotasks = () => act(async () => {});

describe('Toasts', () => {
  it('renders a queued message', () => {
    render(<Toasts />);
    add('Saved', 'success');
    expect(screen.getByText('Saved')).toBeTruthy();
  });

  it('stacks multiple messages in order', () => {
    render(<Toasts />);
    add('first', 'success');
    add('second', 'error');
    const texts = screen.getAllByRole('button').map((b) => b.textContent);
    expect(texts).toEqual(['first', 'second']);
  });

  it('auto-dismisses after five seconds', () => {
    render(<Toasts />);
    add('Saved', 'success');
    expect(screen.queryByText('Saved')).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.queryByText('Saved')).toBeNull();
  });

  it('keeps an error up until it is dismissed', () => {
    render(<Toasts />);
    add('Could not save', 'error');
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    // An error may need acting on or copying — putting it on the same fuse
    // as "Saved" loses the message that most needs reading.
    expect(screen.queryByText('Could not save')).toBeTruthy();
    act(() => {
      screen.getByText('Could not save').click();
    });
    expect(screen.queryByText('Could not save')).toBeNull();
  });

  it('dismisses on click', () => {
    render(<Toasts />);
    add('Saved', 'success');
    act(() => {
      screen.getByText('Saved').click();
    });
    expect(screen.queryByText('Saved')).toBeNull();
  });

  it('pauses the dismiss timer while hovered', () => {
    render(<Toasts />);
    add('Saved', 'success');
    fireEvent.mouseEnter(screen.getByText('Saved'));
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(screen.queryByText('Saved')).toBeTruthy();

    fireEvent.mouseLeave(screen.getByText('Saved'));
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.queryByText('Saved')).toBeNull();
  });

  it('pauses while focused, so the timer never yanks focus mid-read', () => {
    render(<Toasts />);
    add('Saved', 'success');
    fireEvent.focus(screen.getByText('Saved'));
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(screen.queryByText('Saved')).toBeTruthy();
  });

  it('caps the visible stack, dropping the oldest', () => {
    render(<Toasts />);
    for (let i = 1; i <= 8; i++) add(`message ${i}`, 'info');
    const texts = screen.getAllByRole('button').map((b) => b.textContent);
    // Uncapped, a burst runs off the viewport edge where toasts are neither
    // readable nor dismissable. Newest wins — it's the one being waited on.
    expect(texts).toEqual(['message 4', 'message 5', 'message 6', 'message 7', 'message 8']);
  });

  it('stacks top-right, clear of the app header, by default', () => {
    render(<Toasts />);
    const region = screen.getByRole('status');
    expect(region.className).toContain('fixed');
    expect(region.className).toContain('right-4');
    // 4.5rem = AdminShell's h-14 header plus the same 1rem gutter the other
    // edges use. Tucked under the header, a toast is invisible exactly when
    // it matters.
    expect(region.className).toContain('top-[4.5rem]');
    expect(region.className).not.toContain('bottom-4');
  });

  it('moves to the requested corner, dropping the default one', () => {
    render(<Toasts position="bottom-left" />);
    const region = screen.getByRole('status');
    expect(region.className).toContain('left-4');
    expect(region.className).toContain('bottom-4');
    // The default corner's offsets must not linger alongside the new one.
    expect(region.className).not.toContain('right-4');
    expect(region.className).not.toContain('top-[4.5rem]');
  });

  it('keeps the header clearance on the top-left corner too', () => {
    render(<Toasts position="top-left" />);
    const region = screen.getByRole('status');
    expect(region.className).toContain('left-4');
    expect(region.className).toContain('top-[4.5rem]');
  });

  it('renders the live region with no toasts in it when the queue is empty', () => {
    render(<Toasts />);
    const region = screen.getByRole('status');
    expect(region).toBeTruthy();
    expect(region.getAttribute('aria-live')).toBe('polite');
    // A new toast must announce only itself, not re-read the whole stack.
    expect(region.getAttribute('aria-atomic')).toBe('false');
    expect(screen.queryAllByRole('button')).toEqual([]);
  });

  it('warns when a notification is added with no mounted stack', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    add('nobody will see this', 'error');
    await flushMicrotasks();
    expect(warn).toHaveBeenCalled();
    expect(String(warn.mock.calls[0]?.[0])).toMatch(/Toasts/);
  });

  it('does not warn when a stack is mounted', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<Toasts />);
    add('Saved', 'success');
    await flushMicrotasks();
    expect(warn).not.toHaveBeenCalled();
  });

  it('does not warn when the stack mounts in the same commit as the message', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    // A screen that queues from its own mount effect runs that effect before
    // a <Toasts /> rendered after it registers. Checking inline would warn
    // spuriously; the deferred check must see the stack.
    function Screen() {
      useToastStore.getState().addNotification({ message: 'on mount', type: 'info' });
      return null;
    }
    render(
      <>
        <Screen />
        <Toasts />
      </>,
    );
    await flushMicrotasks();

    expect(warn).not.toHaveBeenCalled();
    expect(screen.queryByText('on mount')).toBeTruthy();
  });

  it('stops counting a stack once it unmounts', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const view = render(<Toasts />);
    view.unmount();
    add('nobody will see this either', 'error');
    await flushMicrotasks();
    expect(warn).toHaveBeenCalled();
  });

  it('keeps the mounted-stack bookkeeping off the public store type', () => {
    // Consumers import this store; anything on it is API they can call and
    // desync. The counter behind the dev warning must not be reachable.
    const state = useToastStore.getState() as unknown as Record<string, unknown>;
    expect(Object.keys(state).sort()).toEqual(['addNotification', 'dismiss', 'toasts']);
  });

  it('gives each level a distinct visual treatment', () => {
    render(<Toasts />);
    add('ok', 'success');
    add('bad', 'error');
    add('note', 'info');
    add('careful', 'warning');
    const classes = screen.getAllByRole('button').map((b) => b.className);
    expect(new Set(classes).size).toBe(4);

    // Distinctness alone would still pass if the theme tokens were swapped
    // for arbitrary colours — pin each level to its actual theme-token
    // utility, so a restyle can't silently drop the app's theme.
    const [success, error, info, warning] = classes;
    expect(success).toContain('bg-success');
    expect(error).toContain('bg-destructive');
    expect(warning).toContain('bg-warning');
    expect(info).toContain('bg-card');

    // info is the only level whose border does visual work; the solid levels
    // say so rather than pretending with a low-alpha border over their own
    // background.
    expect(info).toContain('border-border');
    for (const solid of [success, error, warning]) expect(solid).toContain('border-transparent');
  });
});

describe('serverMessage', () => {
  it('extracts a ts-rest error body message', () => {
    expect(serverMessage({ body: { error: { message: 'Name taken' } } }, 'fallback')).toBe(
      'Name taken',
    );
  });

  it('falls back when there is no message', () => {
    expect(serverMessage(new Error('boom'), 'Could not save')).toBe('Could not save');
  });

  it('falls back on a null or undefined error', () => {
    expect(serverMessage(null, 'Could not save')).toBe('Could not save');
    expect(serverMessage(undefined, 'Could not save')).toBe('Could not save');
  });
});
