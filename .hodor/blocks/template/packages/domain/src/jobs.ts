import { createJobs } from '@hodor/core';
import { jobs as jobDefinitions } from './jobs.gen.js';

/**
 * The Jobs seam's composition root (spec §3.1): durable queued work —
 * everything the event bus deliberately isn't. Job definitions live in
 * `*.job.ts` files and land in jobs.gen.ts via hodor sync; enqueue with
 * `jobs.enqueue(someJob, payload)` from services.
 *
 * Without a backend the seam runs jobs inline (immediate, in-process, with
 * retries) — dev-safe. For real durability wire BullMQ:
 *
 *   pnpm add bullmq
 *   import { createBullmqBackend } from '@hodor/core/jobs/bullmq';
 *   export const jobs = createJobs(jobDefinitions, {
 *     ...(process.env['REDIS_URL']
 *       ? { backend: createBullmqBackend({ url: process.env['REDIS_URL'] }) }
 *       : {}),
 *   });
 *
 * How long finished jobs are kept is a `retention` option on the backend.
 * The defaults are `{ age: 3600, count: 500 }` completed and `500` failed:
 *
 *   createBullmqBackend({
 *     url: process.env['REDIS_URL'],
 *     retention: { removeOnComplete: { age: 86_400, count: 1000 } },
 *   })
 *
 * It is set here rather than in hodor.config.ts, and cannot be otherwise:
 * this is a domain file, and the layer law forbids domain -> server, so it
 * cannot read the typed config — the same reason providers.ts configures
 * storage and mail from literals and env. (core 3.6.0–3.7.0 carried a
 * `runs.queue` config key for this; 3.8.0 removed it, because nothing in
 * this layer could ever reach it.)
 *
 * The worker side runs only where HODOR_CONSUMERS selects 'jobs-worker'
 * (jobs.worker.consumer.ts) — one codebase, N topologies.
 */
export const jobs = createJobs(jobDefinitions);
