// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the workRequest table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const WORK_REQUEST_STATE = ['held', 'working', 'done', 'declined', 'failed'] as const;
export type WorkRequestState = (typeof WORK_REQUEST_STATE)[number];
