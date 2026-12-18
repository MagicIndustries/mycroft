// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the decision table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const DECISION_KIND = [
  'architecture',
  'rule',
  'product',
  'process',
  'assumption',
  'conflict',
] as const;
export type DecisionKind = (typeof DECISION_KIND)[number];

export const DECISION_REVIEW = ['unreviewed', 'confirmed', 'wrong', 'superseded'] as const;
export type DecisionReview = (typeof DECISION_REVIEW)[number];
