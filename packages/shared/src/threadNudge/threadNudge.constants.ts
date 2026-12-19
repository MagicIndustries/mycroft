// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the threadNudge table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const THREAD_NUDGE_KIND = ['split', 'rename'] as const;
export type ThreadNudgeKind = (typeof THREAD_NUDGE_KIND)[number];

export const THREAD_NUDGE_SOURCE = ['typing', 'session'] as const;
export type ThreadNudgeSource = (typeof THREAD_NUDGE_SOURCE)[number];

// What the new thread's work is for: the same words an agent carries. Written
// out here because one model's vocabulary may not import another's; a test
// holds the lists equal.
export const THREAD_NUDGE_PURPOSE = [
  'research',
  'plan',
  'build',
  'test',
  'review',
  'challenge',
  'arbitrate',
  'analyze',
  'introspect',
  'operate',
  'coordinate',
] as const;
export type ThreadNudgePurpose = (typeof THREAD_NUDGE_PURPOSE)[number];

export const THREAD_NUDGE_RELATION = ['blocking', 'aside'] as const;
export type ThreadNudgeRelation = (typeof THREAD_NUDGE_RELATION)[number];

// `ignored`: the operator sent the line where it was. `dismissed`: they waved
// the suggestion away. `withdrawn`: Mycroft took it back itself, because a later
// look at what was being typed no longer supported it. Only the first two say
// anything about what the operator wants.
export const THREAD_NUDGE_OUTCOME = [
  'pending',
  'taken',
  // Mycroft started it without asking: a session's split of a thread the operator started.
  'started',
  'ignored',
  'dismissed',
  'withdrawn',
] as const;
export type ThreadNudgeOutcome = (typeof THREAD_NUDGE_OUTCOME)[number];
