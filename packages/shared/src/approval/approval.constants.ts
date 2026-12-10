// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the approval table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const APPROVAL_STATUS = ['pending', 'allowed', 'denied', 'withdrawn'] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUS)[number];
