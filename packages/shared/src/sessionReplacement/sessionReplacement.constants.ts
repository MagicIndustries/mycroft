// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the sessionReplacement table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const SESSION_REPLACEMENT_OUTCOME = ['started', 'failed'] as const;
export type SessionReplacementOutcome = (typeof SESSION_REPLACEMENT_OUTCOME)[number];
