// Owned — the DEFAULT home for a user's pinned nav items, when the app has
// not supplied one. Same zustand+persist pattern as adminNav.store.ts's
// collapse flag and ThemeSwitcher's useTheme.
//
// Per-browser, not per-user: pins stored here do not follow a person to a
// second machine, and two people sharing a device share pins. For a staff
// tool that is a real if minor annoyance, which is exactly why AdminShell
// takes `pins`/`onPinsChange` — an app with a user-preference model wires it
// there and nothing in this file is involved.
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface AdminPinsState {
  pins: string[];
  setPins(pins: string[]): void;
}

export const useAdminPins = create<AdminPinsState>()(
  persist(
    (set) => ({
      pins: [],
      setPins: (pins) => set({ pins }),
    }),
    {
      name: 'hodor-admin-pins',
      // Storage can hold whatever a previous version wrote, or whatever
      // someone pasted into devtools. An unpinned rail is the right answer to
      // a corrupt value; a crash on boot is not, and this is app chrome —
      // it would take the whole screen with it.
      merge: (persisted, current) => {
        const pins = (persisted as { pins?: unknown } | null)?.pins;
        const safe = Array.isArray(pins)
          ? pins.filter((p): p is string => typeof p === 'string')
          : [];
        return { ...current, pins: safe };
      },
    },
  ),
);
