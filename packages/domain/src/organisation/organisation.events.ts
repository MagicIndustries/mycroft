// Organisation module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface OrganisationEvents {
  'organisation.created': { id: number; actor?: number };
  'organisation.removed': { id: number; actor?: number };
}
