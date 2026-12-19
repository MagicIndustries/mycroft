// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the modelPreference table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const MODEL_PREFERENCE_PURPOSE = [
  'research',
  'plan',
  'build',
  'test',
  'review',
  'challenge',
  'arbitrate',
  'analyze',
  'introspect',
  'operate',
  'coordinate',
] as const;
export type ModelPreferencePurpose = (typeof MODEL_PREFERENCE_PURPOSE)[number];

export const MODEL_PREFERENCE_STATUS = ['active', 'proposed', 'retired'] as const;
export type ModelPreferenceStatus = (typeof MODEL_PREFERENCE_STATUS)[number];

export const MODEL_PREFERENCE_SOURCE = ['seed', 'operator', 'mycroft'] as const;
export type ModelPreferenceSource = (typeof MODEL_PREFERENCE_SOURCE)[number];

export const MODEL_PREFERENCE_BASIS = ['untested', 'tested'] as const;
export type ModelPreferenceBasis = (typeof MODEL_PREFERENCE_BASIS)[number];
