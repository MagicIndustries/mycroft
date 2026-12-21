// Notice module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface NoticeEvents {
  'notice.created': { id: number; actor?: number };
  'notice.removed': { id: number; actor?: number };
}
