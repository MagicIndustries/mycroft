// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the accessRequest table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const ACCESS_REQUEST_STATUS = ['pending', 'allowed', 'denied'] as const;
export type AccessRequestStatus = (typeof ACCESS_REQUEST_STATUS)[number];
