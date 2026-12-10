// Owned — which rail groups a person has folded or opened, per browser. Same
// zustand+persist pattern as adminNav.store.ts's collapse flag and
// adminPins.store.ts.
//
// Only a person's own choices are stored. A group nobody has touched has no
// entry, and falls back to the app's `defaultCollapsedGroups` — so an app can
// change its defaults later and everyone who never expressed a preference
// gets the new one.
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface AdminNavGroupsState {
  /** Group name → folded. Absent means "the app's default". */
  folded: Record<string, boolean>;
  setFolded(group: string, folded: boolean): void;
}

export const useAdminNavGroups = create<AdminNavGroupsState>()(
  persist(
    (set) => ({
      folded: {},
      setFolded: (group, folded) =>
        set((state) => ({ folded: { ...state.folded, [group]: folded } })),
    }),
    {
      name: 'hodor-admin-nav-groups',
      // Same reasoning as the pins store: storage holds whatever an older
      // version or a devtools paste put there, and a rail with default
      // folding is the right answer to a corrupt value — a crash in app
      // chrome takes the whole screen with it.
      merge: (persisted, current) => {
        const raw = (persisted as { folded?: unknown } | null)?.folded;
        const folded: Record<string, boolean> = {};
        if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) {
          for (const [group, value] of Object.entries(raw)) {
            if (typeof value === 'boolean') folded[group] = value;
          }
        }
        return { ...current, folded };
      },
    },
  ),
);
