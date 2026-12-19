// Account module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface AccountEvents {
  'account.created': { id: number; actor?: number };
  'account.removed': { id: number; actor?: number };
}
