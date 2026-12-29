// A message a session sends to Mycroft itself (send_message to "mycroft"),
// from being stored to being acted on. Until 2026-12-29 nothing read such a
// message; then the ones who act on them were told as it arrived, from the
// server's memory alone, so one that arrived as the server went down was
// stored and never read.
//
// What marks a message as dealt with is its own record: it is stored as
// waiting (`queued`), and marked as read (`delivered`, with when) once
// everyone who acts on such messages has finished with it. A message still
// waiting when the server starts is therefore one nobody finished with, and
// is handed over again (`unread`). The record is all it reads, so it holds
// across a restart.
//
// A message is never acted on twice:
// - one being acted on in this process is in hand, and is not handed over
//   again by a check that runs meanwhile;
// - one marked as read is never looked at again;
// - one whose handling failed is left waiting and not tried again by this
//   process (a fault that repeats would otherwise repeat every check); the
//   next start tries it once more.
// What is left is the moment between the last listener finishing and the
// mark being written: a server killed in it hands the message over once more
// at its next start. What they hear a second time, each listener reads
// against the record as it then stands.
//
// What it reads and writes is handed in, so it knows nothing of the bridge or
// the database (bridge.service.ts makes the one the server uses).

/** A stored message to Mycroft that nobody has finished with. */
export interface UnreadMessage {
  id: number;
  /** The session that sent it; null when the sender was not known. */
  fromSession_id: number | null;
  body: string;
}

export type ToldListener<S> = (session: S, message: { id: number; text: string }) => Promise<void>;

export interface ToldMycroftDeps<S> {
  /** Mark a message as read: everyone who acts on it has finished. */
  markRead(id: number): Promise<void>;
  /** Stored messages to Mycroft still waiting to be read, oldest first. */
  findUnread(): Promise<UnreadMessage[]>;
  /** The session a stored message came from, when it is still on record. */
  sessionOf(id: number): Promise<S | undefined>;
  /** A listener failed on a message. */
  failed(messageId: number, error: unknown): void;
}

export interface ToldMycroft<S> {
  /** Be told of each message a session sends to Mycroft. */
  on(listener: ToldListener<S>): void;
  /**
   * Hand a message to everyone who acts on such messages, and mark it as read
   * once all of them have finished. False when it is already in hand, or was
   * tried and failed in this process. Never rejects.
   */
  tell(session: S, message: { id: number; text: string }): Promise<boolean>;
  /**
   * Hand over every stored message that is still waiting and not in hand:
   * what a restart left unread. Resolves once each has been dealt with, with
   * how many were handed over. Messages are handed over in the order they
   * were sent.
   */
  unread(): Promise<number>;
}

export function makeToldMycroft<S>(deps: ToldMycroftDeps<S>): ToldMycroft<S> {
  const listeners: ToldListener<S>[] = [];
  const inHand = new Set<number>();
  const failedHere = new Set<number>();

  async function tell(session: S, message: { id: number; text: string }): Promise<boolean> {
    if (inHand.has(message.id) || failedHere.has(message.id)) return false;
    inHand.add(message.id);
    try {
      const came = await Promise.allSettled(listeners.map(async (told) => told(session, message)));
      const bad = came.filter((c): c is PromiseRejectedResult => c.status === 'rejected');
      if (bad.length > 0) {
        for (const c of bad) deps.failed(message.id, c.reason);
        failedHere.add(message.id);
        return true;
      }
      await deps.markRead(message.id);
      return true;
    } catch (error) {
      // The mark could not be written: it stays waiting, for the next start.
      deps.failed(message.id, error);
      failedHere.add(message.id);
      return true;
    } finally {
      inHand.delete(message.id);
    }
  }

  return {
    on(listener) {
      listeners.push(listener);
    },
    tell,
    async unread() {
      const handing: Promise<boolean>[] = [];
      for (const message of await deps.findUnread()) {
        if (inHand.has(message.id) || failedHere.has(message.id)) continue;
        const session =
          message.fromSession_id === null
            ? undefined
            : await deps.sessionOf(message.fromSession_id);
        if (!session) {
          // Nobody to act for: there is nothing to do about it but keep it.
          await deps.markRead(message.id).catch((error) => deps.failed(message.id, error));
          continue;
        }
        // Each listener keeps its own order for one sender's messages
        // (core.service's queue for a piece's worker), so they are handed
        // over in the order sent and waited for together.
        handing.push(tell(session, { id: message.id, text: message.body }));
      }
      return (await Promise.all(handing)).filter(Boolean).length;
    },
  };
}
