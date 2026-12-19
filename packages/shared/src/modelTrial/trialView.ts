import { z } from 'zod';

// A comparison of models at one of Mycroft's own jobs: the same cases put to
// each model, and for each what it answered, whether that was right, how long
// it took and what it used.

export const TrialRunSchema = z.object({
  /** The models to compare, by their names in the catalogue; every enabled one when absent. */
  models: z.array(z.string().min(1).max(100)).max(20).optional(),
});
export const TrialStartedSchema = z.object({
  run: z.string(),
  models: z.array(z.string()),
  cases: z.number().int(),
});

export const TrialSummarySchema = z.object({
  model: z.string(),
  cases: z.number().int(),
  passed: z.number().int(),
  /** Calls that did not come back at all. */
  failedToAnswer: z.number().int(),
  medianMs: z.number().int(),
  /** Null when some call did not report it. */
  tokensIn: z.number().int().nullable(),
  tokensOut: z.number().int().nullable(),
  /** Millionths of a US dollar, as the provider priced the calls; null when it did not. */
  costMicros: z.number().int().nullable(),
});
export type TrialSummary = z.infer<typeof TrialSummarySchema>;

export const TrialResultSchema = z.object({
  caseName: z.string(),
  model: z.string(),
  ok: z.boolean(),
  expected: z.string(),
  got: z.string(),
  /** What was wrong with the answer, or why there was none; null when it was right. */
  error: z.string().nullable(),
  durationMs: z.number().int(),
});

export const TrialViewQuerySchema = z.object({ run: z.string().optional() });
export const TrialViewSchema = z.object({
  /** Null when no comparison has been run. */
  run: z.string().nullable(),
  at: z.coerce.date().nullable(),
  /** How many answers the run was started for; fewer results than this means it is still going. */
  expected: z.number().int(),
  summaries: z.array(TrialSummarySchema),
  results: z.array(TrialResultSchema),
});
export type TrialView = z.infer<typeof TrialViewSchema>;
