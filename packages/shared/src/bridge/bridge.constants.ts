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
// background: its turn has ended but it is waiting on a job it started in the
// background (a deploy being watched, a long build); it takes the message
// when that job ends and wakes it, unless the operator says /interrupt.
// A `working` message is handed over at the session's next tool call
// (the PostToolUse hook), or at the end of the turn if no tool call comes.
export const BRIDGE_DELIVERY = [
  'held',
  'working',
  'woken',
  'starting',
  'queued',
  'kept',
  'background',
] as const;
export type BridgeDelivery = (typeof BRIDGE_DELIVERY)[number];

/** What the operator is told after sending, by how the message will arrive. Plain: whether it is in, and if not, when it will be. */
export const DELIVERY_SAID: Record<BridgeDelivery, string> = {
  held: 'Passed to its session, which was waiting for your answer and has it now.',
  working:
    'Passed to its session. It is busy, so it reads this between steps, usually within seconds, and answers you here.',
  woken:
    'Passed to its session, which was asleep: I have woken it, so its first reply takes a few seconds longer.',
  starting: 'Its session is still starting; this is passed to it as soon as it is up.',
  queued:
    'Queued: its session runs in a terminal, so this goes in with the next prompt typed there.',
  kept: 'Kept: its session gets this with its next turn.',
  background:
    'Not passed on yet: its session is waiting on a job it started in the background, and this goes in when that job ends. Say /interrupt to have it start on this now.',
};
