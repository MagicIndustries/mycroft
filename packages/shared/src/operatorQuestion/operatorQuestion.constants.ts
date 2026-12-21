// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the operatorQuestion table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const OPERATOR_QUESTION_STATUS = ['open', 'answered', 'withdrawn'] as const;
export type OperatorQuestionStatus = (typeof OPERATOR_QUESTION_STATUS)[number];
