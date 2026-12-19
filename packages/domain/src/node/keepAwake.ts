// Whether this machine should be held awake right now. Pure.
//
// Why it exists: on 2026-12-20 the machine Mycroft runs on went to sleep after
// a few idle minutes while work was still going. It then woke for a minute
// every quarter of an hour, the database's container stayed frozen, and an
// hour's work did not happen. A session waiting on something of its own (a
// long command, a watch) holds nothing awake, and neither do Mycroft's own
// scheduled jobs.

// PLACEHOLDER, not measured: how long the machine is still held after the last
// session stopped working, so that what follows a session (handing a waiting
// prompt on, carrying merge news) has started before the machine may sleep.
export const LINGER_MS = 2 * 60_000;

export interface AwakeFacts {
  /** The operator's setting. */
  on: boolean;
  /** Sessions working on this machine now. */
  working: number;
  /** When a session was last seen working, in ms; null when none has been since the server started. */
  lastWorkedAt: number | null;
  now: number;
}

export function shouldHold(facts: AwakeFacts): boolean {
  if (!facts.on) return false;
  if (facts.working > 0) return true;
  return facts.lastWorkedAt !== null && facts.now - facts.lastWorkedAt < LINGER_MS;
}
