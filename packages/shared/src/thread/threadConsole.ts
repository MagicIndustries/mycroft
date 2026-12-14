import { z } from 'zod';
import {
  AGENT_SESSION_NEEDS,
  AGENT_SESSION_STATE,
} from '../agentSession/agentSession.constants.js';
import { NeedItemSchema } from '../agentSession/agentSession.schemas.js';
import { ThreadSchema } from './thread.schemas.js';

// ---- the console's view of threads ----
//
// A thread is one line of the operator's thought: something they are doing or
// keeping up. It owns its prompt history and uses sessions to get work done.
// Its state is worked out from what its sessions are doing, never set by hand.

// Most pressing first: this is also the order the console lists them in.
export const THREAD_STATE = ['needs_you', 'running', 'idle', 'unstarted', 'stale', 'done'] as const;
export type ThreadState = (typeof THREAD_STATE)[number];

/** A session working for a thread, and what it is on. */
export const ThreadWorkerSchema = z.object({
  session_id: z.number().int(),
  title: z.string(),
  state: z.enum(AGENT_SESSION_STATE),
  needs: z.enum(AGENT_SESSION_NEEDS),
  needsNote: z.string().nullable(),
  /** Its own line on where the work stands, when it has given one. */
  line: z.string().nullable(),
  model: z.string().nullable(),
  /** The folder it works in. */
  cwd: z.string(),
});
export type ThreadWorker = z.infer<typeof ThreadWorkerSchema>;

export const ThreadCardSchema = ThreadSchema.extend({
  state: z.enum(THREAD_STATE),
  project: z.string().nullable(),
  workers: z.array(ThreadWorkerSchema),
  /** What its sessions are waiting on the operator for. */
  needs: z.array(NeedItemSchema),
  /** Lines queued with /later and not yet sent on. */
  queued: z.number().int(),
  /** A prompt that could not be handed to a session yet, in words; null when none. */
  blocked: z.string().nullable(),
  /** The latest of its own activity and its sessions'. */
  activeAt: z.coerce.date(),
});
export type ThreadCard = z.infer<typeof ThreadCardSchema>;

export const ThreadsOverviewSchema = z.object({ threads: z.array(ThreadCardSchema) });
export type ThreadsOverview = z.infer<typeof ThreadsOverviewSchema>;

export const TRANSCRIPT_KIND = [
  'prompt',
  'note',
  'later',
  'mycroft',
  'reply',
  'sent',
  'received',
  'report',
  'lifecycle',
] as const;

export const TranscriptItemSchema = z.object({
  key: z.string(),
  at: z.coerce.date(),
  kind: z.enum(TRANSCRIPT_KIND),
  text: z.string(),
  /** The session it came from or the thread it went to; null for the operator's own lines. */
  who: z.string().nullable(),
});
export type TranscriptItem = z.infer<typeof TranscriptItemSchema>;

export const ThreadTranscriptSchema = z.object({
  /** Null for the general line between the operator and Mycroft. */
  thread: ThreadCardSchema.nullable(),
  items: z.array(TranscriptItemSchema),
  /** What was typed here, oldest first, as it was typed. */
  history: z.array(z.string()),
});
export type ThreadTranscript = z.infer<typeof ThreadTranscriptSchema>;

export const ThreadTranscriptQuerySchema = z.object({
  thread_id: z.coerce.number().int().optional(),
});

/** A line typed at the prompt, and the one thread in focus when it was typed. */
export const ThreadSaySchema = z.object({
  text: z.string().min(1),
  thread_id: z.number().int().nullable(),
});
export type ThreadSay = z.infer<typeof ThreadSaySchema>;

export const THREAD_SAID = [
  'started',
  'sent',
  'noted',
  'queued',
  'changed',
  'focus',
  'error',
] as const;
export const ThreadSaidSchema = z.object({
  did: z.enum(THREAD_SAID),
  /** The thread it concerned, when there is one. */
  thread_id: z.number().int().nullable(),
  /** What Mycroft did with the line, in words. */
  message: z.string(),
});
export type ThreadSaid = z.infer<typeof ThreadSaidSchema>;
