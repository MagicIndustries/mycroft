// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the projectArea table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const PROJECT_AREA_WHAT = ['screen', 'folder', 'table', 'route', 'file'] as const;
export type ProjectAreaWhat = (typeof PROJECT_AREA_WHAT)[number];

export const PROJECT_AREA_SOURCE = ['operator', 'analysis'] as const;
export type ProjectAreaSource = (typeof PROJECT_AREA_SOURCE)[number];

export const PROJECT_AREA_STATUS = ['active', 'proposed', 'retired'] as const;
export type ProjectAreaStatus = (typeof PROJECT_AREA_STATUS)[number];
