// SessionInstruction module events — composed into AppEvents (events.ts).
// The payload contract is JSON-safe scalars (docs: providers.md).
export interface SessionInstructionEvents {
  'sessionInstruction.created': { id: number; actor?: number };
  'sessionInstruction.removed': { id: number; actor?: number };
}
