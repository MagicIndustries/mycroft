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
  // Whether a question a session asks is already answered by the operator elsewhere in its chain.
  'settled',
  // Mycroft's own read of a line typed while a thread's session is busy (threads/frontDesk.ts).
  'desk',
  'project_areas',
  // The done gate's independent reviewer (threads/reviewer.ts).
  'review',
] as const;
export type OwnCallJob = (typeof OWN_CALL_JOB)[number];
