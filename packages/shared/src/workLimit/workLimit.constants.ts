// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the workLimit table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const WORK_LIMIT_KIND = [
  'sessions_working',
  'sessions_per_thread',
  'split_depth',
  'tokens_per_thread',
  // No new session starts while the node's one-minute load is at or above this percent of its cores.
  'node_load_percent',
  // No new session starts while the node has less than this many GB of memory free.
  'node_memory_free_gb',
  // A session whose conversation has grown past this many tokens is not
  // restarted with it: the next time it would be, Mycroft starts a fresh
  // session for the same thread with a handover instead.
  'session_context_tokens',
] as const;

// A limit is a ceiling, except these, which are floors: of two in force the higher one is the tighter.
export const WORK_LIMIT_FLOORS: readonly (typeof WORK_LIMIT_KIND)[number][] = [
  'node_memory_free_gb',
];
export type WorkLimitKind = (typeof WORK_LIMIT_KIND)[number];

export const WORK_LIMIT_STATUS = ['active', 'proposed', 'retired'] as const;
export type WorkLimitStatus = (typeof WORK_LIMIT_STATUS)[number];

// `seed`: one of the starting limits, made once; the operator's to change from then on.
export const WORK_LIMIT_SOURCE = ['operator', 'mycroft', 'seed'] as const;
export type WorkLimitSource = (typeof WORK_LIMIT_SOURCE)[number];
