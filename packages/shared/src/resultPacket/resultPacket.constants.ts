// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the resultPacket table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const RESULT_PACKET_KIND = [
  'result',
  'progress',
  'blocked',
  'needs_decision',
  'error',
] as const;
export type ResultPacketKind = (typeof RESULT_PACKET_KIND)[number];

export const RESULT_PACKET_SOURCE = ['agent', 'code'] as const;
export type ResultPacketSource = (typeof RESULT_PACKET_SOURCE)[number];

// The shape of a packet's `details` column, as a plain type so the table can
// name it without importing the schema layer. PacketDetailsSchema in
// resultPacket.schemas.ts is the checked contract and must match it.
export interface ResultPacketDetails {
  changes?: string[] | undefined;
  findings?: string[] | undefined;
  questions?: string[] | undefined;
  outputs?: { label: string; at: string }[] | undefined;
  checks?:
    | {
        name: string;
        state: 'passed' | 'failed' | 'pending' | 'skipped';
        url?: string | undefined;
      }[]
    | undefined;
  branch?: string | undefined;
  pr?: { number: number; url: string } | undefined;
  next?: string | undefined;
  about?: string | undefined;
}
