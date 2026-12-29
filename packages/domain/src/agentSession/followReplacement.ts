// A session grown too long is replaced by a fresh one with a new name
// (threads/replace.service.ts). Anyone still holding the old name — a session
// that was told of it, a thread's notes — must reach the replacement, not
// nothing. Pure: the caller supplies the lookup.

type Linked = { id: number; state: string };

/**
 * From a session that may have ended, walk forward through the sessions that
 * replaced it and return the first one still live; undefined if the chain ends
 * without one. The step limit guards against a loop in bad data.
 */
export async function followReplacement<S extends Linked>(
  from: S,
  replacedBy: (id: number) => Promise<S | undefined>,
  steps = 50,
): Promise<S | undefined> {
  let at: S | undefined = from;
  for (let i = 0; at && i <= steps; i++) {
    if (at.state !== 'ended') return at;
    at = await replacedBy(at.id);
  }
  return undefined;
}
