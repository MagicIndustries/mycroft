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

export const DecisionViewsSchema = z.object({ items: z.array(DecisionViewSchema) });
export type DecisionViews = z.infer<typeof DecisionViewsSchema>;
