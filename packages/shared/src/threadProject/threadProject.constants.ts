// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the threadProject table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const THREAD_PROJECT_HOW = [
  'prompt',
  'area',
  'parent',
  'repo',
  'commits',
  'operator',
  'model',
  // The files its branch changes fall in the project's areas (projectArea).
  'files',
] as const;
export type ThreadProjectHow = (typeof THREAD_PROJECT_HOW)[number];
