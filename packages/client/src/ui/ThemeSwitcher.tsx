// Owned forever — hodor never touches this file. Every import site uses
// these names, so overriding here wins everywhere: replace a re-export with
// your own implementation (wrap the Base or write from scratch).
import { ThemeSwitcherBase, type ThemeSwitcherProps } from './ThemeSwitcher.base.js';

export { useTheme } from './ThemeSwitcher.base.js';
export type { ThemeSwitcherProps } from './ThemeSwitcher.base.js';

const THEMES = ['mycroft', 'emagineer', 'hodor'];

export function ThemeSwitcher({ themes = THEMES }: ThemeSwitcherProps) {
  return <ThemeSwitcherBase themes={themes} />;
}
