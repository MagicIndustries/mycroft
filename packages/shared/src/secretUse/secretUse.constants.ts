// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the secretUse table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const SECRET_USE_OUTCOME = ['used', 'refused'] as const;
export type SecretUseOutcome = (typeof SECRET_USE_OUTCOME)[number];
