// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the decision table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const DECISION_KIND = [
  'architecture',
  'rule',
  'preference',
  'instruction',
  'product',
  'process',
  'assumption',
  'conflict',
] as const;
export type DecisionKind = (typeof DECISION_KIND)[number];

export const DECISION_REVIEW = ['unreviewed', 'confirmed', 'wrong', 'superseded'] as const;
export type DecisionReview = (typeof DECISION_REVIEW)[number];

// How far a decision applies, narrowest first. Each step wider is the
// operator's to take: thread (only the thread it was made in), project (that
// project), area (every project under the same top-level project), always.
export const DECISION_SCOPE = ['thread', 'project', 'area', 'always'] as const;
export type DecisionScope = (typeof DECISION_SCOPE)[number];
