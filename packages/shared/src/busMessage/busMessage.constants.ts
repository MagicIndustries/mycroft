// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the busMessage table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

// message: between sessions, or the operator's words; result: a finished task's
// report; the rest are routed by the message_route rules: progress (a line on
// where work stands), question and answer (between a session and the operator),
// notice (Mycroft's own news).
export const BUS_MESSAGE_KIND = [
  'message',
  'result',
  'progress',
  'question',
  'answer',
  'notice',
] as const;
export type BusMessageKind = (typeof BUS_MESSAGE_KIND)[number];

// kept: waits for the session's next turn and never wakes it on its own.
export const BUS_MESSAGE_STATUS = ['queued', 'kept', 'delivered'] as const;
export type BusMessageStatus = (typeof BUS_MESSAGE_STATUS)[number];
