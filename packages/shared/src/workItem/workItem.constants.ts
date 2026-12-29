// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the workItem table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const WORK_ITEM_STATE = [
  'waiting',
  'working',
  'done',
  'problem',
  'needs_operator',
  'held',
  'set_aside',
] as const;
export type WorkItemState = (typeof WORK_ITEM_STATE)[number];
