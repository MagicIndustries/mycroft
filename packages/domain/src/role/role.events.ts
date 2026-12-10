// Role module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface RoleEvents {
  'role.created': { id: number; actor?: number };
  'role.updated': { id: number; actor?: number };
  'role.removed': { id: number; actor?: number };
}
