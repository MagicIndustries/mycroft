import { useCallback, useEffect, useRef, useState } from 'react';

// Telling the operator that a thread's work has stopped. A long turn used to
// end with nothing but its text arriving, so it was easy to miss while looking
// at another thread or another window (reported 2026-12-19).
//
// A thread has finished when it was running and now is not: it is idle, it
// needs the operator, or it is done. (Running to waiting is not an end: it is
// waiting on another thread or for room.) The console learns this by comparing
// one reading of the threads with the next, so a turn that ends while the page
// is closed is not caught; the server keeps no record of what has been seen.

export interface Watched {
  id: number;
  state: string;
  title: string;
  kind?: string | null;
  owner?: string | null;
}

const ENDS = new Set(['idle', 'needs_you', 'done']);

/** The threads that were running at the last reading and have stopped at this one. */
export function turnsEnded(
  before: ReadonlyMap<number, string>,
  now: readonly Watched[],
): Watched[] {
  return now.filter((t) => before.get(t.id) === 'running' && ENDS.has(t.state));
}

const NOTIFY_KEY = 'mycroft.console.notify';
const UNREAD_KEY = 'mycroft.console.finished';

function readUnread(): Map<number, string> {
  try {
    const raw = JSON.parse(localStorage.getItem(UNREAD_KEY) ?? '{}') as Record<string, string>;
    return new Map(Object.entries(raw).map(([id, at]) => [Number(id), at]));
  } catch {
    return new Map();
  }
}
function writeUnread(unread: ReadonlyMap<number, string>): void {
  try {
    localStorage.setItem(UNREAD_KEY, JSON.stringify(Object.fromEntries(unread)));
  } catch {
    // The marks then last only until the page is reloaded.
  }
}

const canNotify = () => typeof Notification !== 'undefined';
const looking = () =>
  typeof document === 'undefined' ||
  (document.visibilityState === 'visible' && document.hasFocus());

/**
 * Watches the threads for work that has stopped.
 *  - `ended`: when each thread last stopped, until it runs again. A thread's
 *    pane says so under its history.
 *  - `unread`: the threads that stopped while the operator was not looking at
 *    them. They are marked in the list, and counted in the page's title, until
 *    the thread is opened with the window in front.
 *  - `notify`: whether the desktop is told too, which the operator turns on.
 */
export function useFinished(
  threads: readonly Watched[],
  open: readonly number[],
  onOpen: (id: number) => void,
) {
  const before = useRef<Map<number, string> | null>(null);
  const [ended, setEnded] = useState<Map<number, Date>>(() => new Map());
  const [unread, setUnread] = useState<Map<number, string>>(readUnread);
  const [notify, setNotifyState] = useState<boolean>(() => {
    try {
      return (
        localStorage.getItem(NOTIFY_KEY) === 'on' &&
        canNotify() &&
        Notification.permission === 'granted'
      );
    } catch {
      return false;
    }
  });
  const openNow = useRef(open);
  openNow.current = open;
  const go = useRef(onOpen);
  go.current = onOpen;

  useEffect(() => {
    const was = before.current;
    before.current = new Map(threads.map((t) => [t.id, t.state]));
    // The first reading has nothing to compare with.
    if (was === null) return;
    // Mycroft's own threads and helpers start and stop all the time.
    const stopped = turnsEnded(was, threads).filter(
      (t) => t.owner !== 'mycroft' && t.kind !== 'helper',
    );
    const running = threads.filter((t) => t.state === 'running').map((t) => t.id);
    if (stopped.length === 0 && running.length === 0) return;
    const at = new Date();
    setEnded((map) => {
      const next = new Map(map);
      for (const id of running) next.delete(id);
      for (const t of stopped) next.set(t.id, at);
      return next;
    });
    const missed = stopped.filter((t) => !(looking() && openNow.current.includes(t.id)));
    setUnread((map) => {
      const next = new Map(map);
      for (const id of running) next.delete(id);
      for (const t of missed) next.set(t.id, at.toISOString());
      writeUnread(next);
      return next;
    });
    if (notify && canNotify() && Notification.permission === 'granted')
      for (const t of missed) {
        const note = new Notification(t.title, {
          body: t.state === 'needs_you' ? 'Stopped: it needs you.' : 'Finished its turn.',
          tag: `mycroft-thread-${t.id}`,
        });
        note.onclick = () => {
          window.focus();
          go.current(t.id);
          note.close();
        };
      }
  }, [threads, notify]);

  // Opening a thread with the window in front is having seen that it stopped.
  const see = useCallback(() => {
    if (!looking()) return;
    setUnread((map) => {
      if (!openNow.current.some((id) => map.has(id))) return map;
      const next = new Map(map);
      for (const id of openNow.current) next.delete(id);
      writeUnread(next);
      return next;
    });
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: run again whenever which threads are open changes
  useEffect(see, [see, open.join(',')]);
  useEffect(() => {
    window.addEventListener('focus', see);
    document.addEventListener('visibilitychange', see);
    return () => {
      window.removeEventListener('focus', see);
      document.removeEventListener('visibilitychange', see);
    };
  }, [see]);

  // The page's title carries the count, so it shows on the browser's tab.
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\)\s*/, '');
    document.title = unread.size > 0 ? `(${unread.size}) ${base}` : base;
  }, [unread]);

  const setNotify = useCallback(async (on: boolean) => {
    let granted = false;
    if (on && canNotify())
      granted =
        Notification.permission === 'granted' ||
        (await Notification.requestPermission()) === 'granted';
    try {
      localStorage.setItem(NOTIFY_KEY, granted ? 'on' : 'off');
    } catch {
      // The choice then lasts only until the page is reloaded.
    }
    setNotifyState(granted);
    return granted;
  }, []);

  return { ended, unread, notify, setNotify, canNotify: canNotify() };
}
