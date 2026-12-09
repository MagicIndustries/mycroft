import { createEventBus } from '@hodor/core';

/**
 * App domain events — the PubSub seam's composition point (docs/providers.md).
 *
 * The convention: a module that provides events exports its own event
 * interface from a `<name>.events.ts` next to the service that emits them,
 * and AppEvents extends the lot. `events.emit` / `events.on` are then typed
 * end-to-end, and each module's events are declared where they're emitted:
 *
 *   // post/post.events.ts
 *   export interface PostEvents {
 *     'post.created': { id: number; actor?: number };
 *     'post.published': { id: number; publishedAt: string };
 *   }
 *
 *   // events.ts
 *   export interface AppEvents extends PostEvents, MediaEvents {}
 *
 * Generated services emit '<model>.created' / '<model>.removed' with
 * `{ id, actor? }` payloads — the index signature below admits those until
 * you tighten each module; delete it once every module declares its events.
 *
 * Split topology (core >= 0.2.2): give the bus a Redis transport and the same
 * emit reaches every process (HODOR_APIS / HODOR_CONSUMERS) — payloads must
 * stay JSON-safe (ids and scalars, not rows with Dates). Durable work belongs
 * on the Jobs seam, not the bus (pub/sub is fire-and-forget).
 *
 *   pnpm add ioredis
 *   import { createRedisTransport } from '@hodor/core/pubsub/redis';
 *   export const events = createEventBus<AppEvents>({
 *     ...(process.env['REDIS_URL']
 *       ? { transport: createRedisTransport({ url: process.env['REDIS_URL'] }) }
 *       : {}),
 *   });
 */
export interface AppEvents {
  [event: string]: { id: number; actor?: number };
}

export const events = createEventBus<AppEvents>();
