---
name: hodor-build-pipeline
description: Build long-running staged work — an import, ingest, backfill or reconciliation over a source you do not control. Use when the work takes minutes, has stages, and must survive dying halfway.
---

# Build a pipeline

Long-running staged work has a settled shape. Most of it was learned by
getting it wrong in production, so deviate deliberately, not by default.
Full reasoning: `docs/pipelines.md` in the hodor repo.

## Decide first

1. **Consumer, not job.** A two-hour import is not a retryable unit. The
   pipeline is a consumer that owns its loop; the retryable unit lives inside.
2. **The batch is the retryable unit.** Each batch is an idempotent upsert,
   retried inline a bounded number of times, and a completed batch writes a
   checkpoint. Resumability then falls out of the retry design instead of
   being machinery you build and keep correct.
3. **Stages are a declared linear sequence.** A checkpoint is
   `(stage, batch)` — a position in a list, not a graph. Write the dependency
   reasoning beside the sequence; do not compute it.
4. **Do not parallelise until you have counted the rows.** In a real pipeline
   one tail stage held 86% of them: the win was batching *within* it, and
   parallelising the small stages would have shaved seconds off two hours.
5. **Land raw rows in staging, reconcile set-based in SQL.** Idempotency is
   easier to argue about over a statement than over a loop, and a failed run
   leaves staging for inspection instead of half-updated real tables.

## Build

1. `<name>.consumer.ts` under `packages/domain/src/**`; `hodor sync` wires it.
2. Bound the batch **for lock hold time**, not for throughput, and give the
   pipeline process its own slice of the connection budget. Structural limits
   beat a dynamic throttle you have to tune.
3. Instrument as you go — `run.stage(name)`, `run.progress(done, total)` or
   `advance()`, `run.checkpoint({ stage, batch })`. All batched; safe per row.
4. **Only one at a time, and beware the trap**: if merely *existing* is enough
   to block, a wedged run halts the pipeline permanently and silently. Consult
   the run's `verdict`, not just its `status` — deciding a run is dead is the
   Observer's job (observability block), because a wedged process cannot
   report that it is wedged.

## Failure policy — write it before the first run

Three bands. The middle one is where the thinking goes.

- **Fatal:** acquisition failed; a required column is missing; **a stage read
  more than 0 rows and wrote 0**. That last is an incident promoted to a law —
  an unchanged source produces *updates*, not silence — and it catches wrong
  parse, wrong guard and wrong vocabulary without anticipating which.
- **Fatal:** skipped rows exceed a stated share of rows read. Pick a round
  number now and say it is a placeholder.
- **Tolerable:** individual skipped and malformed rows below that, **counted
  separately**. "The file is broken" and "upstream sent odd data" are
  different diagnoses.

Add assertions on the **source** before trusting it (row-count ranges,
required columns, value domains) and an independent **invariant** on your own
data afterwards — a total derivable two ways that must agree. Classify
structural warnings; never just count them.

## Before you call it done

- **Query the tables**, do not read the log. A full run once logged every
  stage with a run id and recorded nothing: `registerRunSink` is **per
  process**, and a CLI entry point never runs the server's composition root.
  Core ≥ 3.15.0 warns; older cores are silent.
- **Await the terminal state** if the process exits — `await run.finish()`,
  and `await flushRunSinks()` before a deliberate `process.exit()`. A sink
  write is a database write and exiting kills it in flight, leaving a
  completed run recorded as `running`.
- **Measure your stall thresholds; do not choose them.** They are per stage,
  declared in `packages/shared/src/observability/stallPolicy.ts`. A measured
  run went **46.93s** without a word at a stage boundary while batch cadence
  within that stage never exceeded 0.864s — a threshold reasoned from cadence
  alone would have been wrong by two orders of magnitude and would have
  declared healthy work dead.
