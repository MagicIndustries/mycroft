// Owned forever — hodor never touches this file. Every import site uses
// these names, so overriding here wins everywhere: replace a re-export with
// your own implementation (wrap the Base or write from scratch).
import { DataTableBase } from './DataTable.base.js';

export const DataTable = DataTableBase;
export type { Column, DataTableProps, RowAction } from './DataTable.base.js';
