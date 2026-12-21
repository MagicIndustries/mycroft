// OperatorQuestion module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface OperatorQuestionEvents {
  'operatorQuestion.created': { id: number; actor?: number };
  'operatorQuestion.removed': { id: number; actor?: number };
}
