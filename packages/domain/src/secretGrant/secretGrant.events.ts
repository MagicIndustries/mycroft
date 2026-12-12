// SecretGrant module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface SecretGrantEvents {
  'secretGrant.created': { id: number; actor?: number };
  'secretGrant.removed': { id: number; actor?: number };
}
