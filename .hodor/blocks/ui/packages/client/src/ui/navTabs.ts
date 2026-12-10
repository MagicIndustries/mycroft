// Owned forever — hodor never touches this file. Every import site uses
// these names, so overriding here wins everywhere: replace a re-export with
// your own implementation (wrap the Base or write from scratch).
export {
  resolveTabbedItemBase as resolveTabbedItem,
  resolveTabStripBase as resolveTabStrip,
  tabbedItemActiveBase as tabbedItemActive,
  ownsRouteBase as ownsRoute,
} from './navTabs.base.js';
export type { NavTabLike, TabbedItemLike } from './navTabs.base.js';
