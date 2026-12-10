// Owned forever — hodor never touches this file. Every import site uses
// these names, so overriding here wins everywhere: replace a re-export with
// your own implementation (wrap the Base or write from scratch).
import type { ComponentProps } from 'react';
import { AdminShellBase } from './AdminShell.base.js';

/** This app's default for the admin nav rail's icons — the one place to
 *  flip it, rather than passing `showIcons` at every AdminShell call site.
 *  A call site can still override per-render if it ever needs to. */
const SHOW_NAV_ICONS = true;

export function AdminShell(props: ComponentProps<typeof AdminShellBase>) {
  return <AdminShellBase showIcons={SHOW_NAV_ICONS} {...props} />;
}
export type { NavArea, NavItem } from './AdminShell.base.js';
export { useAdminContentWidth } from './AdminShell.base.js';
