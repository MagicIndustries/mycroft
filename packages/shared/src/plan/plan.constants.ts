// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the plan table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const PLAN_STATUS = ['running', 'checking', 'done', 'stopped'] as const;
export type PlanStatus = (typeof PLAN_STATUS)[number];
