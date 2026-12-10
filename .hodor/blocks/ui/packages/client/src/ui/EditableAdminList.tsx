// Owned forever — hodor never touches this file. Every import site uses
// these names, so overriding here wins everywhere: replace a re-export with
// your own implementation (wrap the Base or write from scratch).
import { EditableAdminListBase } from './EditableAdminList.base.js';

export const EditableAdminList = EditableAdminListBase;
export type {
  EditableAdminListProps,
  EditableColumn,
  EditableInput,
} from './EditableAdminList.base.js';
