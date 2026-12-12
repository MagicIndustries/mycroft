// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the secret table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const SECRET_LEVEL = ['read', 'write', 'admin'] as const;
export type SecretLevel = (typeof SECRET_LEVEL)[number];

export const SECRET_ENVIRONMENT = ['any', 'local', 'test', 'staging', 'production'] as const;
export type SecretEnvironment = (typeof SECRET_ENVIRONMENT)[number];
