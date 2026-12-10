// Owned forever — hodor never touches this file. Every import site uses
// these names, so overriding here wins everywhere: replace a re-export with
// your own implementation (wrap the Base or write from scratch).
import {
  allSelectedBase,
  matchesFilterBase,
  toggleAllBase,
  toggleIdBase,
} from './selection.base.js';

export const allSelected = allSelectedBase;
export const matchesFilter = matchesFilterBase;
export const toggleAll = toggleAllBase;
export const toggleId = toggleIdBase;
