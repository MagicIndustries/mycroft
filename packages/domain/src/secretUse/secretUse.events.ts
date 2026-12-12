// SecretUse module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface SecretUseEvents {
  'secretUse.created': { id: number; actor?: number };
  'secretUse.removed': { id: number; actor?: number };
}
