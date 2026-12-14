import { useTheme } from './ThemeSwitcher.base.js';

/** Set once the Mycroft look has been made this browser's starting choice. */
const DEFAULTED_KEY = 'mycroft-theme-defaulted';

function apply(theme: string, dark: boolean): void {
  const root = document.documentElement;
  if (theme === 'default') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', theme);
  root.classList.toggle('dark', dark);
}

/**
 * Applies the chosen theme for every screen. The switcher only applies it
 * while it is on screen, and the console is drawn outside the admin shell.
 * A browser starts on the dark Mycroft theme once; a later choice in the
 * switcher is kept.
 */
export function bootTheme(): void {
  try {
    if (localStorage.getItem(DEFAULTED_KEY) === null) {
      localStorage.setItem(DEFAULTED_KEY, '1');
      useTheme.setState({ theme: 'mycroft', dark: true });
    }
  } catch {
    // Storage is unavailable: show the Mycroft look for this visit.
    useTheme.setState({ theme: 'mycroft', dark: true });
  }
  const now = useTheme.getState();
  apply(now.theme, now.dark);
  useTheme.subscribe((state) => apply(state.theme, state.dark));
}
