// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
//
// Ephemeral user feedback: a queue of short messages rendered fixed in the
// corner, auto-dismissing. Deliberately client-only — a "Save failed" toast
// is a local consequence of a request the client already awaited, so routing
// it through the server would add a delivery-failure mode to the one message
// that most needs to arrive. For server-originated notifications that must
// survive a closed tab, use the `notifications` block (and `notifications-ui`
// to pipe them into this toast).
import { useEffect, useState } from 'react';
import { create } from 'zustand';

export type ToastLevel = 'success' | 'error' | 'info' | 'warning';

export interface Toast {
  id: number;
  message: string;
  type: ToastLevel;
}

/**
 * The public store shape. Deliberately just the queue and the two verbs —
 * the mounted-stack bookkeeping behind the development warning is module
 * state below, not part of this type, so no consumer can desync the counter
 * by calling into it. Behaviour can be added to a published type later;
 * narrowing one cannot.
 */
export interface ToastState {
  toasts: Toast[];
  addNotification(input: { message: string; type: ToastLevel }): void;
  dismiss(id: number): void;
}

/**
 * How long each level stays up. `null` means "until dismissed": an error is
 * something the user may need to act on or copy, so putting it on the same
 * five-second fuse as "Saved" loses the one message that most needs reading.
 */
const DISMISS_AFTER_MS: Record<ToastLevel, number | null> = {
  success: 5000,
  info: 5000,
  warning: 5000,
  error: null,
};

/**
 * Cap on visible toasts. The stack is fixed-position and grows away from its
 * corner, so an uncapped burst runs off the viewport edge where the toasts
 * are neither readable nor dismissable. Oldest drops out rather than newest
 * being refused — the most recent message is the one being waited on.
 */
const MAX_TOASTS = 5;

let nextId = 1;

// How many <Toasts /> stacks are mounted. Module state, not store state:
// nothing renders from it, and keeping it off ToastState is what stops it
// leaking into the public type. Only ToastsBase touches it.
let mountedStacks = 0;

function registerStack(): () => void {
  mountedStacks += 1;
  return () => {
    mountedStacks = Math.max(0, mountedStacks - 1);
  };
}

/**
 * Whether to emit development-only diagnostics. Guarded rather than reading
 * `import.meta.env.DEV` directly: this is framework code, and a consumer
 * bundled by anything other than Vite has no `import.meta.env` at all.
 */
function isDev(): boolean {
  try {
    return Boolean((import.meta as { env?: { DEV?: boolean } }).env?.DEV);
  } catch {
    return false;
  }
}

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  addNotification({ message, type }) {
    // A notification with no mounted stack is silently discarded — the
    // failure mode is invisible, because nothing errors and the message
    // simply never appears. Fail loudly in dev instead.
    //
    // Deferred by a microtask: a screen that queues a message from its own
    // mount effect runs that effect before a <Toasts /> mounted later in the
    // same commit registers, so checking inline would warn spuriously. The
    // microtask drains after the whole passive-effect flush.
    if (isDev()) {
      queueMicrotask(() => {
        if (mountedStacks === 0) {
          console.warn(
            `[Toasts] "${message}" was queued but no <Toasts /> is mounted, so nobody will see it. ` +
              'Mount <Toasts /> once in the app shell.',
          );
        }
      });
    }
    const id = nextId++;
    set((s) => ({ toasts: [...s.toasts, { id, message, type }].slice(-MAX_TOASTS) }));
  },
  dismiss(id) {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },
}));

/** The notification hook every call site uses. */
export function useNotificationBase() {
  const addNotification = useToastStore((s) => s.addNotification);
  return { addNotification };
}

/** Extracts the server error message from a ts-rest error body, if any. */
export function serverMessageBase(error: unknown, fallback: string): string {
  const body = (error as { body?: { error?: { message?: string } } })?.body;
  return body?.error?.message ?? fallback;
}

// Level styling uses the template's theme tokens, so light/dark and per-theme
// palettes (themes.css) come free and an adopting app inherits its own theme
// rather than this block's. There is no --info token; info takes the neutral
// card treatment, and is the only level whose border does any visual work —
// the others say so with `border-transparent` rather than pretending with a
// low-alpha border over their own solid background.
const LEVEL_CLASS: Record<ToastLevel, string> = {
  success: 'border-transparent bg-success text-success-foreground',
  error: 'border-transparent bg-destructive text-destructive-foreground',
  warning: 'border-transparent bg-warning text-warning-foreground',
  info: 'border-border bg-card text-card-foreground',
};

export type ToastPosition = 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';

/**
 * Clears AdminShell's sticky header (`h-14` = 3.5rem) with the same 1rem
 * gutter the other edges use. A hard offset rather than a measurement: the
 * header is a fixed height in the block that owns both, and a top toast
 * tucked under it would be invisible exactly when it matters.
 */
const BELOW_HEADER = 'top-[4.5rem]';

// Which corner the stack occupies. Not cosmetic in either direction:
// bottom-right is where admin UIs conventionally park a floating
// "New <thing>" button, and a toast covering the app's primary action is
// worse than one in another corner — found dogfooding, since the app this
// pattern came from had no FAB. Top-right is the default because that is
// where feedback is looked for, and it collides with nothing the shell puts
// on screen.
const POSITION_CLASS: Record<ToastPosition, string> = {
  'top-right': `right-4 ${BELOW_HEADER} items-end`,
  'top-left': `left-4 ${BELOW_HEADER} items-start`,
  'bottom-right': 'right-4 bottom-4 items-end',
  'bottom-left': 'left-4 bottom-4 items-start',
};

/**
 * One toast, owning its own dismiss timer.
 *
 * The timer lives here rather than in the store so that pausing is local
 * component state — the store needs no pause/resume API, and nothing has to
 * reach into it to hold a timer. Hover or focus pauses; leaving or blurring
 * restarts the full duration (a reader who came back deserves the whole time
 * again, not the remainder). A focused toast therefore never auto-dismisses,
 * which is what stops the timer yanking focus out to <body> mid-read.
 */
function ToastRow({ toast, onDismiss }: { toast: Toast; onDismiss(id: number): void }) {
  const [paused, setPaused] = useState(false);
  const duration = DISMISS_AFTER_MS[toast.type];

  useEffect(() => {
    if (duration === null || paused) return;
    const timer = setTimeout(() => onDismiss(toast.id), duration);
    return () => clearTimeout(timer);
  }, [duration, paused, toast.id, onDismiss]);

  return (
    <button
      type="button"
      onClick={() => onDismiss(toast.id)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`pointer-events-auto rounded-md border px-4 py-3 text-left text-sm shadow-lg ${LEVEL_CLASS[toast.type]}`}
    >
      {toast.message}
    </button>
  );
}

export interface ToastsProps {
  /**
   * Which corner to stack in. Defaults to top-right, below the app header —
   * where users look for feedback, and clear of a bottom-right FAB.
   */
  position?: ToastPosition;
}

/**
 * Fixed-corner toast stack. Mount ONCE, in the app shell — mounting it per
 * screen means any screen that forgets shows nothing at all, silently.
 */
export function ToastsBase({ position = 'top-right' }: ToastsProps = {}) {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);

  // registerStack() returns its own release function, so mount/unmount stays
  // balanced even with several stacks mounted during a migration.
  useEffect(() => registerStack(), []);

  return (
    <div
      className={`pointer-events-none fixed z-[2000] flex max-w-sm flex-col gap-2 ${POSITION_CLASS[position]}`}
      role="status"
      aria-live="polite"
      // Screen readers announce mutations inside an already-present live
      // region; a region created together with its first toast is
      // unreliably announced. So the container always renders, empty or
      // not, and only its children are conditional. It is fixed and
      // pointer-events-none, so an empty one costs nothing visually.
      //
      // role="status" implies aria-atomic="true" by default, which would
      // re-read the whole stack on every new toast. Override it so a
      // fourth toast only announces itself.
      aria-atomic="false"
    >
      {toasts.map((t) => (
        <ToastRow key={t.id} toast={t} onDismiss={dismiss} />
      ))}
    </div>
  );
}
