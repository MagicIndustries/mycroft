// What the server pushes to open consoles about threads. hodor sync merges this
// into SocketEvents; packages/server/src/sockets.ts decides who receives it.
export interface ThreadSocketEvents {
  /** A thread, or the general line (id 0), changed. Refetch. */
  'thread.changed': { id: number };
}
