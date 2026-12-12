// Secret module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface SecretEvents {
  'secret.created': { id: number; actor?: number };
  'secret.removed': { id: number; actor?: number };
  'secret.rotated': { id: number; actor?: number };
}
