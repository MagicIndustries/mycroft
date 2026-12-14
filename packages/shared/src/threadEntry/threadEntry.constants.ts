// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the threadEntry table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const THREAD_ENTRY_KIND = ['prompt', 'note', 'later'] as const;
export type ThreadEntryKind = (typeof THREAD_ENTRY_KIND)[number];
