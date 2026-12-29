// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the coreTurn table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const CORE_TURN_TRIGGER = ['line', 'packet', 'answer', 'stalled', 'handover'] as const;
export type CoreTurnTrigger = (typeof CORE_TURN_TRIGGER)[number];
