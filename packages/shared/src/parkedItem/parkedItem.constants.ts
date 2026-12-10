// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the parkedItem table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const PARKED_ITEM_TRIGGER = ['session_idle', 'next_day'] as const;
export type ParkedItemTrigger = (typeof PARKED_ITEM_TRIGGER)[number];

export const PARKED_ITEM_STATUS = ['waiting', 'due', 'done'] as const;
export type ParkedItemStatus = (typeof PARKED_ITEM_STATUS)[number];
