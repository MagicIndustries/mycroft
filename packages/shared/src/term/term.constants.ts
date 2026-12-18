// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the term table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const TERM_STATUS = ['active', 'proposed', 'retired'] as const;
export type TermStatus = (typeof TERM_STATUS)[number];

export const TERM_SOURCE = ['operator', 'mycroft', 'imported'] as const;
export type TermSource = (typeof TERM_SOURCE)[number];
