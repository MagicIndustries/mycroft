// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the mergeConflict table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const MERGE_CONFLICT_AGAINST = ['main', 'thread'] as const;
export type MergeConflictAgainst = (typeof MERGE_CONFLICT_AGAINST)[number];

export const MERGE_CONFLICT_STATE = ['open', 'resolved', 'gone', 'superseded'] as const;
export type MergeConflictState = (typeof MERGE_CONFLICT_STATE)[number];

export const MERGE_CONFLICT_KEPT = ['both', 'ours', 'theirs', 'mixed'] as const;
export type MergeConflictKept = (typeof MERGE_CONFLICT_KEPT)[number];

export const MERGE_CONFLICT_RULED_BY = ['mycroft', 'operator'] as const;
export type MergeConflictRuledBy = (typeof MERGE_CONFLICT_RULED_BY)[number];
