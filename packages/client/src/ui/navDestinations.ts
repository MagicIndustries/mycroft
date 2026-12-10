// Owned forever — hodor never touches this file. Every import site uses
// these names, so overriding here wins everywhere: replace a re-export with
// your own implementation (wrap the Base or write from scratch).
export {
  toDestinationsBase as toDestinations,
  filterDestinationsBase as filterDestinations,
} from './navDestinations.base.js';
export type { Destination, NavItemLike } from './navDestinations.base.js';
