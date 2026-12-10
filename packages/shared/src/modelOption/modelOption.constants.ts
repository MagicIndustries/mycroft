// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the modelOption table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const MODEL_OPTION_RUNTIME = ['claude_code', 'openai_compatible'] as const;
export type ModelOptionRuntime = (typeof MODEL_OPTION_RUNTIME)[number];
