// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the workLimit table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const WORK_LIMIT_KIND = [
  'sessions_working',
  'sessions_per_thread',
  'split_depth',
  'tokens_per_thread',
] as const;
export type WorkLimitKind = (typeof WORK_LIMIT_KIND)[number];

export const WORK_LIMIT_STATUS = ['active', 'proposed', 'retired'] as const;
export type WorkLimitStatus = (typeof WORK_LIMIT_STATUS)[number];

// `seed`: one of the starting limits, made once; the operator's to change from then on.
export const WORK_LIMIT_SOURCE = ['operator', 'mycroft', 'seed'] as const;
export type WorkLimitSource = (typeof WORK_LIMIT_SOURCE)[number];
