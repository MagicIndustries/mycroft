// User module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface UserEvents {
  'user.created': { id: number; actor?: number };
  'user.removed': { id: number; actor?: number };
  'user.role-assigned': { id: number; actor?: number };
}
