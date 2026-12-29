import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

// Telling the operator that a thread's work has stopped. A long turn used to
// end with nothing but its text arriving, so it was easy to miss while looking
// at another thread or another window (reported 2026-12-19).
//
// A thread has finished when it was running and now is not: it is idle, it
// needs the operator, or it is done. (Running to waiting is not an end: it is
// waiting on another thread or for room.)
//
// The mark in the list comes from the server, which records when a thread's
// work stopped and when the operator last looked at it (`unseen` on its card),
// so a turn that ends while the page is closed is still marked, and looking at
// it on one device clears it on every other. What this page works out itself,
// by comparing one reading of the threads with the next, is only the moment to
// tell the desktop, and the time shown under an open thread's history.

export interface Watched {
  id: number;
  state: string;
  title: string;
  kind?: string | null;
  owner?: string | null;
  /** Its work stopped and the operator has not looked at it since. */
  unseen?: boolean;
  stoppedAt?: Date | string | null;
}

const ENDS = new Set(['idle', 'needs_you', 'stuck', 'done']);

/** The threads that were running at the last reading and have stopped at this one. */
export function turnsEnded(
  before: ReadonlyMap<number, string>,
  now: readonly Watched[],
): Watched[] {
  return now.filter((t) => before.get(t.id) === 'running' && ENDS.has(t.state));
}

const NOTIFY_KEY = 'mycroft.console.notify';
const canNotify = () => typeof Notification !== 'undefined';
const looking = () =>
  typeof document === 'undefined' ||
  (document.visibilityState === 'visible' && document.hasFocus());

/**
 * Watches the threads for work that has stopped.
 *  - `ended`: when each thread last stopped, until it runs again. A thread's
 *    pane says so under its history.
 *  - `unread`: the threads whose work stopped and that the operator has not
 *    looked at since, as the server has it. They are marked in the list, and
 *    counted in the page's title, until the thread is opened with the window
 *    in front: `onSeen` is then called with them, to tell the server.
 *  - `notify`: whether the desktop is told too, which the operator turns on.
 */
export function useFinished(
  threads: readonly Watched[],
  open: readonly number[],
  onOpen: (id: number) => void,
  onSeen: (ids: number[]) => void = () => {},
) {
  const before = useRef<Map<number, string> | null>(null);
  const [ended, setEnded] = useState<Map<number, Date>>(() => new Map());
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
  const tell = useRef(onSeen);
  tell.current = onSeen;
  const unreadKey = threads
    .filter((t) => t.unseen)
    .map((t) => `${t.id}@${t.stoppedAt ? new Date(t.stoppedAt).toISOString() : ''}`)
    .join(',');
  // biome-ignore lint/correctness/useExhaustiveDependencies: the key says all that matters of the threads
  const unread = useMemo(
    () =>
      new Map(
        threads
          .filter((t) => t.unseen)
          .map((t) => [t.id, t.stoppedAt ? new Date(t.stoppedAt).toISOString() : '']),
      ),
    [unreadKey],
  );
  const unreadNow = useRef(unread);
  unreadNow.current = unread;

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
    if (notify && canNotify() && Notification.permission === 'granted')
      for (const t of missed) {
        const note = new Notification(t.title, {
          body:
            t.state === 'needs_you'
              ? 'Stopped: it needs you.'
              : t.state === 'stuck'
                ? 'Stopped: something went wrong. Open it to see what.'
                : 'Finished its turn.',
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
    const seen = openNow.current.filter((id) => unreadNow.current.has(id));
    if (seen.length > 0) tell.current(seen);
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: run again whenever which threads are open, or which are marked, changes
  useEffect(see, [see, open.join(','), unreadKey]);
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
