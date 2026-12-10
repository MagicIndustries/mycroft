// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the busMessage table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const BUS_MESSAGE_KIND = ['message', 'result'] as const;
export type BusMessageKind = (typeof BUS_MESSAGE_KIND)[number];

export const BUS_MESSAGE_STATUS = ['queued', 'delivered'] as const;
export type BusMessageStatus = (typeof BUS_MESSAGE_STATUS)[number];
