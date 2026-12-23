// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the planStep table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const PLAN_STEP_STATE = ['waiting', 'started', 'done', 'failed', 'cancelled'] as const;
export type PlanStepState = (typeof PLAN_STEP_STATE)[number];
