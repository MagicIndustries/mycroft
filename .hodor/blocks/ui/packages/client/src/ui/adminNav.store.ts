// Owned — persisted admin nav-rail collapse state, same zustand+persist
// pattern as ThemeSwitcher.base.tsx's useTheme.
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface AdminNavState {
  collapsed: boolean;
  setCollapsed(collapsed: boolean): void;
}

/** Persisted so the choice survives reloads — same pattern as useTheme. */
export const useAdminNav = create<AdminNavState>()(
  persist(
    (set) => ({
      collapsed: false,
      setCollapsed: (collapsed) => set({ collapsed }),
    }),
    { name: 'hodor-admin-nav' },
  ),
);
