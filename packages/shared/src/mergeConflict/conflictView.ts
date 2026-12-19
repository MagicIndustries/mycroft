import { z } from 'zod';
import {
  MERGE_CONFLICT_AGAINST,
  MERGE_CONFLICT_KEPT,
  MERGE_CONFLICT_RULED_BY,
  MERGE_CONFLICT_STATE,
} from './mergeConflict.constants.js';

// A merge conflict as the console shows it: the record, with the names of the
// things it points at, so no screen has to look them up.

export const ConflictViewSchema = z.object({
  id: z.number().int(),
  /** The thread whose branch conflicts; for two unlanded threads, the one the record is held under. */
  thread_id: z.number().int(),
  thread: z.string(),
  /** The other thread of a pair, or the thread whose landing brought a conflict with the default branch about. */
  otherThread_id: z.number().int().nullable(),
  otherThread: z.string().nullable(),
  project_id: z.number().int().nullable(),
  project: z.string().nullable(),
  repo: z.string(),
  /** The repo's page on the web, for links to its branches and commits; null when its remote is not known. */
  repoUrl: z.string().nullable(),
  branch: z.string(),
  against: z.enum(MERGE_CONFLICT_AGAINST),
  files: z.array(z.string()),
  state: z.enum(MERGE_CONFLICT_STATE),
  /** How it ended, or what it follows from. */
  note: z.string().nullable(),
  createdAt: z.coerce.date(),
  /** When it stopped being open. */
  resolvedAt: z.coerce.date().nullable(),
  /** The commit that settled it. */
  resolutionSha: z.string().nullable(),
  kept: z.enum(MERGE_CONFLICT_KEPT).nullable(),
  whatKept: z.string().nullable(),
  reasoning: z.string().nullable(),
  /** The session that said how it was resolved. */
  reportedBy: z.string().nullable(),
  /** What a session asked when both sides could not be kept. */
  asked: z.string().nullable(),
  ruling: z.string().nullable(),
  rulingReason: z.string().nullable(),
  ruledBy: z.enum(MERGE_CONFLICT_RULED_BY).nullable(),
  /** A side's change was dropped and nobody had ruled on it. */
  unruled: z.boolean(),
  /** Resolved, and nobody has said what was kept or why. */
  unexplained: z.boolean(),
  decision_id: z.number().int().nullable(),
});
export type ConflictView = z.infer<typeof ConflictViewSchema>;

export const ConflictViewsSchema = z.object({ items: z.array(ConflictViewSchema) });
export type ConflictViews = z.infer<typeof ConflictViewsSchema>;
