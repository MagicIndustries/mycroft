// Owned forever — hodor never touches this file. Every import site uses
// these names, so overriding here wins everywhere: replace a re-export with
// your own implementation (wrap the Base or write from scratch).
import { nextSortBase, useListQueryBase } from './listQuery.base.js';

export const nextSort = nextSortBase;
export const useListQuery = useListQueryBase;
export type { ListQuery } from './listQuery.base.js';
