// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the thread table and the schema layer can depend
// on it. Add a value here and both sides pick it up.

// How a thread that split out of another stands to it: `blocking` has to be
// finished before its parent can be; an `aside` is work the parent only gave
// rise to, and the parent does not wait for it.
export const THREAD_RELATION = ['blocking', 'aside'] as const;
export type ThreadRelation = (typeof THREAD_RELATION)[number];

// Who made the split: the operator by command, the operator by taking a
// suggestion Mycroft made while they typed, or a session that proposed it.
export const THREAD_SPLIT_BY = ['operator', 'suggestion', 'session'] as const;
export type ThreadSplitBy = (typeof THREAD_SPLIT_BY)[number];
