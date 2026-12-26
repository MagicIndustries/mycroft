// How a bus message reached (or will reach) its session.
//   held / working — lands at the end of the session's current turn
//   woken          — the session was restarted with it
//   queued         — waits for the session's next prompt
// `starting`: the session is being started or restarted right now; the message
// is kept and handed over with the prompt that start carries, or at the end of
// its first turn. `queued`: only a person at the session's own terminal can
// move it on.
// kept: left for the session's next turn without waking it (a finished
// thread's result, when its waiting session did not ask to carry on with it).
export const BRIDGE_DELIVERY = ['held', 'working', 'woken', 'starting', 'queued', 'kept'] as const;
export type BridgeDelivery = (typeof BRIDGE_DELIVERY)[number];

/** What the operator is told after sending, by how the message will arrive. Plain: whether it is in, and if not, when it will be. */
export const DELIVERY_SAID: Record<BridgeDelivery, string> = {
  held: 'Delivered: the session was waiting for an answer and has it now.',
  working: 'Sent: its session is in the middle of a turn; this goes in when that turn ends.',
  woken: 'Delivered: the session had stopped, so it was started again with this.',
  starting: 'Sent: its session is still starting; this goes in as soon as it is up.',
  queued:
    'Queued: its session runs in a terminal, so this goes in with the next prompt typed there.',
  kept: 'Kept: its session gets this with its next turn.',
};
