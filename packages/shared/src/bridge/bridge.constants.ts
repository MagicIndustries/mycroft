// How a bus message reached (or will reach) its session.
//   held / working — lands at the end of the session's current turn
//   woken          — the session was restarted with it
//   queued         — waits for the session's next prompt
// `starting`: the session is being started or restarted right now; the message
// is kept and handed over with the prompt that start carries, or at the end of
// its first turn. `queued`: only a person at the session's own terminal can
// move it on.
export const BRIDGE_DELIVERY = ['held', 'working', 'woken', 'starting', 'queued'] as const;
export type BridgeDelivery = (typeof BRIDGE_DELIVERY)[number];
