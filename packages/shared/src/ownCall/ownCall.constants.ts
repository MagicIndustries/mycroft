// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the ownCall table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const OWN_CALL_JOB = [
  'route',
  'title',
  'split',
  'term',
  'rules',
  'general',
  'conflict',
  'risk',
  'trial',
  'intake',
  'project_areas',
  // The done gate's independent reviewer (threads/reviewer.ts).
  'review',
] as const;
export type OwnCallJob = (typeof OWN_CALL_JOB)[number];
