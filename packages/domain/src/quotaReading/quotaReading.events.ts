// QuotaReading module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface QuotaReadingEvents {
  'quotaReading.created': { id: number; actor?: number };
  'quotaReading.removed': { id: number; actor?: number };
}
