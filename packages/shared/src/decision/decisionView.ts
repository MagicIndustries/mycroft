import { z } from 'zod';
import { DecisionSchema } from './decision.schemas.js';

// A decision as the register shows it: the record, with the names of what it
// points at, so the screen can filter by project and repo without lookups.

export const DecisionViewSchema = DecisionSchema.extend({
  project: z.string().nullable(),
  /** The repo it was made in, when its thread worked in exactly one. */
  repo: z.string().nullable(),
  thread: z.string().nullable(),
  /** The session that recorded it; null when a person did. */
  session: z.string().nullable(),
});
export type DecisionView = z.infer<typeof DecisionViewSchema>;

/** Asking for the decisions and rules already written down in a project's repos to be collected. */
export const DecisionCollectSchema = z.object({ project_id: z.coerce.number().int() });
export type DecisionCollect = z.infer<typeof DecisionCollectSchema>;

export const DecisionCollectedSchema = z.object({
  /** One line for each file that was read, saying what came of it. */
  files: z.array(z.string()),
  /** How many were found, and how many of those were new to the register. */
  found: z.number().int(),
  added: z.number().int(),
});
export type DecisionCollected = z.infer<typeof DecisionCollectedSchema>;

export const DecisionViewsSchema = z.object({ items: z.array(DecisionViewSchema) });
export type DecisionViews = z.infer<typeof DecisionViewsSchema>;
