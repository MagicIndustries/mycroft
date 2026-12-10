// How a bus message reached (or will reach) its session.
//   held / working — lands at the end of the session's current turn
//   woken          — the session was restarted with it
//   queued         — waits for the session's next prompt
export const BRIDGE_DELIVERY = ['held', 'working', 'woken', 'queued'] as const;
export type BridgeDelivery = (typeof BRIDGE_DELIVERY)[number];
