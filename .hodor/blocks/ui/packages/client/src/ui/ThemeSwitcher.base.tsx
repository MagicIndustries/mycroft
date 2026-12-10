// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { useEffect } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface ThemeState {
  /** A [data-theme] name from themes.css, or 'default' (no attribute). */
  theme: string;
  dark: boolean;
  setTheme(theme: string): void;
  setDark(dark: boolean): void;
}

/** Persisted so the choice survives reloads; applied to <html> below. */
export const useTheme = create<ThemeState>()(
  persist(
    (set) => ({
      theme: 'default',
      dark: false,
      setTheme: (theme) => set({ theme }),
      setDark: (dark) => set({ dark }),
    }),
    { name: 'hodor-theme' },
  ),
);

function apply(theme: string, dark: boolean): void {
  const root = document.documentElement;
  if (theme === 'default') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', theme);
  root.classList.toggle('dark', dark);
}

export interface ThemeSwitcherProps {
  /** The selectable [data-theme] names (plus 'default'). */
  themes?: string[];
}

/**
 * Pick a named theme (themes.css) and toggle light/dark. Drop into the
 * AdminShell header slot: <AdminShell header={<ThemeSwitcher />}>.
 */
export function ThemeSwitcherBase({ themes = ['emagineer', 'hodor'] }: ThemeSwitcherProps) {
  const theme = useTheme((s) => s.theme);
  const dark = useTheme((s) => s.dark);
  const setTheme = useTheme((s) => s.setTheme);
  const setDark = useTheme((s) => s.setDark);

  useEffect(() => apply(theme, dark), [theme, dark]);

  return (
    <div className="flex items-center gap-1.5 px-2">
      <select
        aria-label="Theme"
        className="w-full rounded-md border border-border bg-background px-2 py-1 text-xs text-muted-foreground"
        value={theme}
        onChange={(e) => setTheme(e.target.value)}
      >
        <option value="default">default</option>
        {themes.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
      <button
        type="button"
        aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
        title={dark ? 'Light mode' : 'Dark mode'}
        className="rounded-md border border-border px-2 py-1 text-xs text-muted-foreground hover:bg-secondary"
        onClick={() => setDark(!dark)}
      >
        {dark ? '☀' : '☾'}
      </button>
    </div>
  );
}
