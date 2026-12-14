import { defineSockets } from '@hodor/core';
import type { AppEvents } from '@app/domain/events.js';
import type { SocketEvents } from '@app/shared/socketEvents.gen.js';

// Owned forever — which AppEvents leave the server over WebSocket, and for
// whom (websockets spec, docs/sockets.md). Nothing is pushed until an event
// is declared here; servers keep emitting domain events and never talk to
// sockets directly.
//
// The second type argument is the client-facing wire contract: each pushing
// module exports a `<name>.socket.ts` interface from packages/shared next to
// its contract, and `hodor sync` merges them into SocketEvents. Declaring an
// event here that SocketEvents doesn't name (or the reverse) is a compile
// error — server and client stay in lockstep with no hand-written wire types.
//
//   // packages/shared/src/post/post.socket.ts
//   export interface PostSocketEvents {
//     'post.published': { id: number };
//   }
//
//   export const sockets = defineSockets<AppEvents, SocketEvents>({
//     events: {
//       'post.published': {
//         authorize: (actor) => actor !== null,     // who may receive it
//         wire: ({ id }) => ({ id }),               // reshape for the wire
//       },
//       'notification.created': {
//         authorize: (actor, p) => actor?.id === p.userId,
//         scope: (p) => `user:${p.userId}`,         // channel-scoped delivery
//       },
//     },
//   });

export const sockets = defineSockets<AppEvents, SocketEvents>({
  events: {
    // Any signed-in person may know that a session changed; what they may then
    // read is decided by the routes they refetch.
    'agentSession.changed': {
      authorize: (actor) => actor !== null,
      wire: ({ id }) => ({ id }),
    },
    'thread.changed': {
      authorize: (actor) => actor !== null,
      wire: ({ id }) => ({ id }),
    },
  },
});
