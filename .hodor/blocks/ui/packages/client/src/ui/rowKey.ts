// Owned forever — hodor never touches this file. Every import site uses
// these names, so overriding here wins everywhere: replace a re-export with
// your own implementation (wrap the Base or write from scratch).
import { rowKeyBase } from './rowKey.base.js';

export const rowKey = rowKeyBase;
export type { Identified, RowId } from './rowKey.base.js';
