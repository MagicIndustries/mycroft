// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { LogOut } from 'lucide-react';
import { cn } from '../lib/utils.js';

export interface UserMenuProps {
  /** Shown in the dropdown's identity line, and — absent `initials` — used
   *  to derive the avatar's two-letter fallback (its own first two
   *  characters, uppercased). Typically the signed-in actor's email; pass
   *  nothing for a menu with no identity line (still shows the avatar and
   *  Sign out). */
  label?: string;
  /** Overrides the avatar glyph derived from `label`. */
  initials?: string;
  /** Wire to your own auth store — e.g. `() => useAuth.getState().setToken(null)`. */
  onSignOut: () => void;
  /** Extra menu items rendered above the Sign out entry (e.g. "My
   *  profile", an SSO cross-surface handoff link) — additive, not a
   *  replacement seam. A render-prop, not plain nodes: `close` closes the
   *  menu the same way Sign out's own button does, so an item's onClick
   *  can call it after navigating/acting instead of leaving the menu open
   *  behind the new screen. Each item is still responsible for its own
   *  `role="menuitem"`. */
  children?: (close: () => void) => ReactNode;
}

/**
 * A ready-made avatar button + dropdown for AdminShell's header slot:
 * `<AdminShell header={<UserMenu label={actor?.email} onSignOut={...} />}>`.
 * Click-to-open, closes on outside click. No auth/session dependency of
 * its own — deliberately prop-driven so this block stays dependency-free
 * of any specific auth store; the app supplies `label`/`onSignOut` from
 * whatever it uses (the identity block's `useActor`/`useAuth`, or
 * something else entirely).
 */
export function UserMenuBase({ label, initials, onSignOut, children }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const glyph = initials ?? (label ? label.slice(0, 2).toUpperCase() : '?');

  return (
    <div className="relative" ref={wrapperRef}>
      <button
        type="button"
        aria-label="User menu"
        aria-expanded={open}
        className="flex size-9 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-85"
        onClick={() => setOpen((v) => !v)}
      >
        {glyph}
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute right-0 top-[calc(100%+8px)] z-20 w-56 rounded-md border border-border bg-background p-1 shadow-md"
        >
          {label ? (
            <div className="truncate px-3 py-2 text-sm text-muted-foreground">{label}</div>
          ) : null}
          {label ? <div className="my-1 h-px bg-border" /> : null}
          {children?.(() => setOpen(false))}
          <button
            type="button"
            role="menuitem"
            className={cn(
              'flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-destructive hover:bg-secondary',
            )}
            onClick={() => {
              setOpen(false);
              onSignOut();
            }}
          >
            <LogOut className="size-4" />
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}
