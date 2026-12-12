// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the connection table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const CONNECTION_KIND = ['cli', 'mcp', 'api'] as const;
export type ConnectionKind = (typeof CONNECTION_KIND)[number];
