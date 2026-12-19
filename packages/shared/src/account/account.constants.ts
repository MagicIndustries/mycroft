// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the account table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const ACCOUNT_PROVIDER = ['anthropic', 'openai', 'local', 'other'] as const;
export type AccountProvider = (typeof ACCOUNT_PROVIDER)[number];

export const ACCOUNT_KIND = ['subscription', 'api', 'local'] as const;
export type AccountKind = (typeof ACCOUNT_KIND)[number];

export const ACCOUNT_USAGE = ['claude_code', 'own_count', 'none'] as const;
export type AccountUsage = (typeof ACCOUNT_USAGE)[number];
