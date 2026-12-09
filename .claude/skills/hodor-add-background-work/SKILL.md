---
name: hodor-add-background-work
description: Add a job, consumer, or subscriber — durable retryable work, lifecycle work that owns a loop, or a reaction to a domain event. Use whenever work should happen outside a request.
---

# Add background work

Three shapes. Picking the wrong one is the mistake that costs a rewrite, so
choose before you write.

| | use when | retried by |
|---|---|---|
| **job** (`*.job.ts`) | a durable unit worth retrying **whole** | the queue, with backoff |
| **consumer** (`*.consumer.ts`) | lifecycle work that owns its own loop, or long staged work | nothing — it owns the loop |
| **subscriber** (`*.subscriber.ts`) | a reaction to a domain event on the bus | the bus's own policy |

**If the unit takes minutes or reads a source you do not control, it is a
consumer and you want the `hodor-build-pipeline` skill, not this one.** A two-hour
import is not a retryable unit.

## Steps

1. Drop the file under `packages/domain/src/**`. `hodor sync` wires it —
   there is no registration step, and if a `.gen` index looks wrong the input
   is wrong, not the index.
2. **A job** declares its name in an ADR-0007 family (`notify.`, `derive.`,
   `ingest.`, `sync.`) and its `attempts`. A schedule is an option, not a
   separate thing: `schedule: { cron: '0 3 * * *', payload: {} }` or
   `{ every: 60_000, payload: {} }` — cluster-safe via the queue's own
   repeatable jobs when a queue is configured, a local timer in dev.
3. **A consumer** declares a `phase` (`afterDb` | `beforeListen` |
   `afterListen`) and must clean up in `stop()`, in reverse order of `start()`.
   Anything it starts on an interval must be cleared on the abort signal.
4. **Non-request writes stamp the System user** — `createSystemActor(id)` with
   the identity block's seeded row. A write with no actor is a row nobody can
   explain later.
5. Use `ctx.run` — it is always present, never `undefined`. `stage()` says
   where you are, `progress()`/`advance()` say how far, `note()` records
   something worth remembering. All batched; safe per item.
6. **Do not call `finish()` or `fail()` in a job or consumer handler.** The
   wrapper owns the terminal state and guarantees it even when the handler
   throws. That guarantee is the whole point.

## Gates

`pnpm typecheck && pnpm test && pnpm lint` — and if the work writes anything,
**query the table** rather than reading the log. A run that logs every stage
with a run id can still have recorded nothing at all: sink registration is per
process, and a CLI entry point that never runs the server's composition root
gets the logging default silently.
