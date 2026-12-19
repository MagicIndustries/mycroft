// ModelPreference module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface ModelPreferenceEvents {
  'modelPreference.created': { id: number; actor?: number };
  'modelPreference.removed': { id: number; actor?: number };
}
