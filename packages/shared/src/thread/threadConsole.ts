import { z } from 'zod';
import { QuestionViewSchema } from '../operatorQuestion/question.js';
import {
  AGENT_PURPOSE,
  AGENT_SESSION_NEEDS,
  AGENT_SESSION_STATE,
  AGENT_STARTED_BY,
} from '../agentSession/agentSession.constants.js';
import { NeedItemSchema } from '../agentSession/agentSession.schemas.js';
import { ConflictViewSchema } from '../mergeConflict/conflictView.js';
import { THREAD_NUDGE_KIND, THREAD_NUDGE_SOURCE } from '../threadNudge/threadNudge.constants.js';
import { DECISION_REVIEW, DECISION_SCOPE } from '../decision/decision.constants.js';
import { THREAD_OWNER, THREAD_RELATION } from './thread.constants.js';
import { TRANSCRIPT_VOICE } from './transcriptVoice.js';
import { ThreadSchema } from './thread.schemas.js';
import { AccountQuotaSchema } from '../quotaReading/accountQuota.js';
import { NodeLoadViewSchema } from '../nodeLoad/nodeLoadView.js';
import { FILE_KIND } from './paths.js';

// ---- the console's view of threads ----
//
// A thread is one line of the operator's thought: something they are doing or
// keeping up. It owns its prompt history and uses sessions to get work done.
// Its state is worked out from what its sessions are doing, never set by hand.

// Most pressing first: this is also the order the console lists them in.
// `waiting`: it has work to start and is held until there is room for another session.
// `stuck`: something went wrong that is Mycroft's to put right (a message that
// has not gone in, a line not handed over, a turn cut short), not a question
// for the operator. "Needs you" is only for a question or a permission (the
// operator, 2026-12-28).
export const THREAD_STATE = [
  'needs_you',
  'stuck',
  'running',
  'waiting',
  'idle',
  'unstarted',
  'stale',
  'done',
] as const;
export type ThreadState = (typeof THREAD_STATE)[number];

// How a thread Mycroft's core speaks for stands, worked out from its work
// items alone (domain threads/state.ts, coreState). `working`: a piece of its
// work is under way. `needs_you`: something waits on the operator. `problem`:
// a piece of work came to a problem. `held`: the operator stopped it and it
// waits for their "go". `quiet`: none of those.
export const CORE_THREAD_STATE = ['working', 'needs_you', 'problem', 'held', 'quiet'] as const;
export type CoreThreadState = (typeof CORE_THREAD_STATE)[number];

/** A session working for a thread, and what it is on. */
export const ThreadWorkerSchema = z.object({
  session_id: z.number().int(),
  title: z.string(),
  state: z.enum(AGENT_SESSION_STATE),
  needs: z.enum(AGENT_SESSION_NEEDS),
  needsNote: z.string().nullable(),
  /** Its own line on where the work stands, when it has given one. */
  line: z.string().nullable(),
  /** The model it reports running on, else the one asked for. */
  model: z.string().nullable(),
  /** Its effort or reasoning setting, when its model has one and reports it. */
  effort: z.string().nullable(),
  permissionMode: z.string().nullable(),
  /** What it is for; null when nobody has said. */
  purpose: z.enum(AGENT_PURPOSE).nullable(),
  /** What started it; null for a session from before that was recorded. */
  startedBy: z.enum(AGENT_STARTED_BY).nullable(),
  /** The title of the session it sits under, when another agent asked for it. */
  parent: z.string().nullable(),
  /** The machine it runs on. */
  node: z.string(),
  /** The tool call it is making right now, when it is working and reports them. */
  command: z.string().nullable(),
  /** The folder it works in. */
  cwd: z.string(),
  /** Tokens its model calls have used so far; all zero when it keeps no count. */
  tokens: z.object({
    input: z.number().int(),
    cacheWrite: z.number().int(),
    cacheRead: z.number().int(),
    output: z.number().int(),
    calls: z.number().int(),
  }),
});
export type ThreadWorker = z.infer<typeof ThreadWorkerSchema>;

/**
 * Something Mycroft, or a session, suggests the operator do with a thread:
 * split a line of work out of it, or give it a name that fits what it has
 * become. It is only ever a suggestion; nothing happens until it is taken.
 */
export const ThreadNudgeViewSchema = z.object({
  id: z.number().int(),
  kind: z.enum(THREAD_NUDGE_KIND),
  source: z.enum(THREAD_NUDGE_SOURCE),
  /** The new thread's title, or the thread's new name. */
  title: z.string(),
  relation: z.enum(THREAD_RELATION).nullable(),
  reason: z.string().nullable(),
  /** How many earlier prompts would be carried to the new thread. */
  carries: z.number().int(),
});
export type ThreadNudgeView = z.infer<typeof ThreadNudgeViewSchema>;

export const ThreadCardSchema = ThreadSchema.extend({
  state: z.enum(THREAD_STATE),
  /** For a thread Mycroft's core speaks for: how it stands, from its work items. Absent for any other thread. */
  coreState: z.enum(CORE_THREAD_STATE).optional(),
  /** For a thread Mycroft's core speaks for: how many of its pieces of work are under way now. Absent for any other thread. */
  underWay: z.number().int().optional(),
  project: z.string().nullable(),
  workers: z.array(ThreadWorkerSchema),
  /** Tokens used by the model calls Mycroft made for this thread itself: naming it, choosing its model, checking its actions. */
  ownTokens: z.object({
    input: z.number().int(),
    cacheWrite: z.number().int(),
    cacheRead: z.number().int(),
    output: z.number().int(),
    calls: z.number().int(),
  }),
  /** What its sessions are waiting on the operator for. */
  needs: z.array(NeedItemSchema),
  /** Lines queued with /later and not yet sent on. */
  queued: z.number().int(),
  /** Messages still waiting to reach its sessions, and since when; null when none. */
  // `why` is what the operator was told when the oldest was sent (where it is
  // waiting); `lost` is true once it has waited longer than any turn
  // plausibly takes (state.ts, STUCK_MAIL_AFTER_MS).
  mail: z
    .object({
      count: z.number().int(),
      since: z.coerce.date(),
      why: z.string().nullable().optional(),
      lost: z.boolean().optional(),
    })
    .nullable()
    .optional(),
  /** The title of the thread it split out of; null for a thread at the top. */
  parentTitle: z.string().nullable().optional(),
  /** A prompt that could not be handed to a session yet, in words; null when none. */
  blocked: z.string().nullable(),
  /** The latest of its own activity and its sessions'. */
  activeAt: z.coerce.date(),
  /** The oldest suggestion still waiting on the operator; null when none. */
  nudge: ThreadNudgeViewSchema.nullable(),
  /** Every project it belongs to, and how each link was made. */
  links: z.array(
    z.object({
      project_id: z.number().int(),
      name: z.string(),
      kind: z.string(),
      how: z.string(),
      parent_id: z.number().int().nullable().optional(),
    }),
  ),
  /** The initiative, or failing that the area, it is filed under; null when it has neither. */
  headline: z.string().nullable(),
  /** What that headline sits under (mycroft, for Web Clipper), when it sits under something. */
  headlineWithin: z.string().nullable().optional(),
  /** The web page of the repo it works in, when it works in exactly one whose remote is known: what a commit or pull request named in its history is linked against. */
  repoUrl: z.string().nullable(),
  /** The title of the session that split it out, when one did. */
  originSession: z.string().nullable(),
  /** Merge conflicts it is or was on either side of, newest first. */
  conflicts: z.array(ConflictViewSchema),
  /** Its work stopped and the operator has not looked at it since. */
  unseen: z.boolean(),
  // Its session's turn is over, but a job it started (a deploy being watched,
  // a test run) is still going: what the job is, and what the session said.
  waitingOn: z.object({ job: z.string(), said: z.string().nullable() }).nullable().optional(),
  // A deployment for this thread that is not over: what goes where, and how it stands.
  deploying: z
    .object({
      id: z.number().int(),
      project: z.string(),
      environment: z.string(),
      state: z.string(),
      url: z.string().nullable(),
    })
    .nullable()
    .optional(),
});
export type ThreadCard = z.infer<typeof ThreadCardSchema>;

/**
 * One thing in the needs-you list: everything that waits on the operator, in
 * one place. Kinds: `need` (a session waits on a yes/no, a parked note fell
 * due, a permission or failure), `question` (a session asked something, with
 * options), `held` (the thread waits on the operator: a prompt not handed on,
 * or Mycroft wants it looked at), `notice` (Mycroft says something that
 * belongs to no thread).
 */
export const NeedsYouItemSchema = z.object({
  key: z.string(),
  kind: z.enum(['need', 'question', 'held', 'notice']),
  /** The thread it is in; null for a notice. */
  thread_id: z.number().int().nullable(),
  /** The thread's title, or the notice's. */
  title: z.string(),
  /** Why it is here, in a few words. */
  reason: z.string(),
  /** What it says, as markdown; null when the reason says it all. */
  detail: z.string().nullable(),
  /** Since when it has waited. */
  since: z.coerce.date(),
  need: NeedItemSchema.nullable(),
  question: QuestionViewSchema.nullable(),
  notice_id: z.number().int().nullable(),
});
export type NeedsYouItem = z.infer<typeof NeedsYouItemSchema>;

/** What the operator does with a notice: let it go, or start a thread from it with their words. */
export const NoticeSettleSchema = z.discriminatedUnion('do', [
  z.object({ id: z.number().int(), do: z.literal('dismiss') }),
  z.object({
    id: z.number().int(),
    do: z.literal('start'),
    text: z.string().trim().min(1).max(20000),
  }),
]);
export type NoticeSettle = z.infer<typeof NoticeSettleSchema>;

export const ThreadsOverviewSchema = z.object({
  threads: z.array(ThreadCardSchema),
  /** Everything waiting on the operator, oldest wait first. */
  needsYou: z.array(NeedsYouItemSchema),
  /** Sessions working now, and how many may at once; null when nothing limits it. */
  capacity: z.object({
    working: z.number().int(),
    limit: z.number().int().nullable(),
    /** Why a new session would not start now; null when one would. */
    held: z.string().nullable(),
  }),
  /** What is kept and not yet acted on: notes, and lines queued with /later. */
  backlog: z.object({ notes: z.number().int(), queued: z.number().int() }),
  /** Lines typed with no thread in focus that became threads: the line's id and the thread it opened. */
  opened: z.array(z.object({ entry_id: z.number().int(), thread_id: z.number().int() })),
  /** Lines typed with no thread in focus that Mycroft has finished reading, and what came of each. */
  answered: z.array(z.object({ entry_id: z.number().int(), outcome: z.string() })),
  /** Each account and how much of its limits is used, as last read. */
  quotas: z.array(AccountQuotaSchema),
  /** Each node and how busy it was when last read. */
  nodes: z.array(NodeLoadViewSchema),
  /**
   * Operations on environments (deploys) not over, and those that ended
   * lately: always in view, whichever thread is open (the operator,
   * 2026-12-27: "emagineer-core deploying to hubtest, with a status").
   */
  operations: z
    .array(
      z.object({
        id: z.number().int(),
        project: z.string(),
        environment: z.string(),
        target: z.string(),
        ref: z.string(),
        state: z.string(),
        startedAt: z.coerce.date().nullable(),
        finishedAt: z.coerce.date().nullable(),
        thread_id: z.number().int().nullable(),
        url: z.string().nullable(),
      }),
    )
    .default([]),
});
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
  'decision',
  'question',
  'progress',
] as const;

export const TranscriptItemSchema = z.object({
  key: z.string(),
  at: z.coerce.date(),
  kind: z.enum(TRANSCRIPT_KIND),
  /** Who the line is for: the console draws each voice differently. */
  voice: z.enum(TRANSCRIPT_VOICE),
  text: z.string(),
  /** The session it came from or the thread it went to; null for the operator's own lines. */
  who: z.string().nullable(),
  /** For something a thread's session said or reported: that thread, as the list names it. */
  from: z
    .object({
      thread_id: z.number().int(),
      title: z.string(),
      purpose: z.enum(AGENT_PURPOSE).nullable(),
    })
    .optional(),
  /**
   * Said only in answer to one of Mycroft's own notices, wanting nothing of
   * the operator: drawn as one short line that opens to the whole.
   */
  brief: z.boolean().optional(),
  /** For a question a session put to the operator: its options and where it stands. */
  question: QuestionViewSchema.optional(),
  /** For a line that is a recorded decision: what the operator can do with it in place. */
  decision: z
    .object({
      id: z.number().int(),
      scope: z.enum(DECISION_SCOPE),
      scopeAsked: z.enum(DECISION_SCOPE).nullable(),
      review: z.enum(DECISION_REVIEW),
    })
    .optional(),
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
  /** For a line that starts a new thread: the model it runs on, by its catalogue name. */
  model: z.string().min(1).max(100).nullable().optional(),
});
export type ThreadSay = z.infer<typeof ThreadSaySchema>;

/** What is being typed, sent while it is typed so a split can be suggested. */
export const ThreadSuggestSchema = z.object({
  text: z.string().min(1),
  thread_id: z.number().int(),
});
export type ThreadSuggest = z.infer<typeof ThreadSuggestSchema>;
export const ThreadSuggestedSchema = z.object({ nudge: ThreadNudgeViewSchema.nullable() });
export type ThreadSuggested = z.infer<typeof ThreadSuggestedSchema>;

/** The pinned threads, in the order they are to be listed. */
export const ThreadArrangeSchema = z.object({ pinned: z.array(z.number().int()) });
export type ThreadArrange = z.infer<typeof ThreadArrangeSchema>;

/** The threads the operator has just looked at. */
export const ThreadSeenSchema = z.object({ ids: z.array(z.number().int()) });
/** How many of them had stopped since they were last looked at. */
export const ThreadSeenResultSchema = z.object({ seen: z.number().int() });

// ---- what is kept ----
//
// A note, or a line queued with /later, that nothing has yet been done with.
// These are what the operator can feed in when there is room for more work.
export const KeptItemSchema = z.object({
  id: z.number().int(),
  kind: z.enum(['note', 'later']),
  text: z.string(),
  /** The thread it was kept on; null when it was typed to Mycroft with none in focus. */
  thread_id: z.number().int().nullable(),
  thread: z.string().nullable(),
  at: z.coerce.date(),
});
export type KeptItem = z.infer<typeof KeptItemSchema>;
export const KeptListSchema = z.object({ items: z.array(KeptItemSchema) });

// ---- what a thread produced, and the files it names ----

/** A file a thread, or a thread under it, added or changed. */
export const OutputItemSchema = z.object({
  /** Where it is on the machine. */
  path: z.string(),
  name: z.string(),
  /** The folder it sits in, inside its repo. */
  folder: z.string(),
  kind: z.enum(FILE_KIND),
  size: z.number().int(),
  changedAt: z.coerce.date(),
  thread_id: z.number().int(),
  thread: z.string(),
  /** Whether the thread asked about made it itself, or a thread under it did. */
  own: z.boolean(),
  /** How many older copies of the same file other threads in the family hold; only the newest is listed. */
  earlier: z.number().int(),
});
export type OutputItem = z.infer<typeof OutputItemSchema>;
/** A page a session published and handed back the address of. */
export const OutputPageSchema = z.object({
  url: z.string(),
  thread_id: z.number().int(),
  thread: z.string(),
  /** When it was last named: a page published again keeps its address. */
  at: z.coerce.date(),
});
export type OutputPage = z.infer<typeof OutputPageSchema>;
export const ThreadOutputsSchema = z.object({
  /** Published pages, most recently named first. */
  pages: z.array(OutputPageSchema),
  items: z.array(OutputItemSchema),
  /** How many more there are than are listed. */
  more: z.number().int(),
});
export type ThreadOutputs = z.infer<typeof ThreadOutputsSchema>;
export const ThreadOutputsQuerySchema = z.object({ thread_id: z.coerce.number().int() });

/** A file as the console may show it: `data` (base64) for a picture small enough to preview, `text` for a document small enough to read. */
export const FileViewSchema = z.object({
  path: z.string(),
  name: z.string(),
  kind: z.enum(FILE_KIND),
  folder: z.boolean(),
  size: z.number().int(),
  type: z.string().nullable(),
  data: z.string().nullable(),
  /** The words of a document small enough to read in place; null for anything else. */
  text: z.string().nullable(),
});
export type FileView = z.infer<typeof FileViewSchema>;
/** The path as it was written, and the thread it was said in, which is where a relative one is looked for. */
export const FileQuerySchema = z.object({
  path: z.string().min(1),
  thread_id: z.coerce.number().int().optional(),
});
export const FileOpenSchema = z.object({
  path: z.string().min(1),
  thread_id: z.number().int().nullable().optional(),
  /** Show it in the Finder and do not open it. */
  reveal: z.boolean().optional(),
});
export type FileOpen = z.infer<typeof FileOpenSchema>;
export const FileOpenedSchema = z.object({ ok: z.boolean(), message: z.string() });
export type FileOpened = z.infer<typeof FileOpenedSchema>;

/** What to do with a kept item: start the work it describes, or set it aside as dealt with. */
export const KeptSettleSchema = z.object({
  id: z.number().int(),
  do: z.enum(['start', 'aside']),
});
export type KeptSettle = z.infer<typeof KeptSettleSchema>;

export const ThreadNudgeAnswerSchema = z.object({ id: z.number().int() });

// How far down threads are opened up wherever they are listed: only the
// threads; then the sessions working for each (and, under Mycroft's own
// threads, each thing it did); then the sub-agents; then the tool calls.
export const THREAD_DEPTH = ['threads', 'sessions', 'agents', 'commands'] as const;
export type ThreadDepth = (typeof THREAD_DEPTH)[number];

// ---- the tree ----
//
// Everything that is working, as things and the lines between them: threads,
// the threads split out of them, the sessions working for a thread, and the
// sub-agents a session started. Kept as a plain graph, not a nested list, so
// the same answer feeds the indented history screen now and a drawn or 3D
// view later without changing shape.

// `action` is one thing Mycroft did by itself, under one of its own threads;
// `command` is one tool call, under the session or sub-agent that made it.
export const TREE_NODE_KIND = ['thread', 'session', 'agent', 'action', 'command'] as const;
export const TREE_LINK_KIND = [
  'split',
  'works_for',
  'spawned',
  'did',
  'ran',
  'messaged',
  'acted_on',
] as const;

export const TreeNodeSchema = z.object({
  /** Unique across kinds: t4, s79, a79-<agent id>. */
  id: z.string(),
  /**
   * Whose it is. Mycroft's own threads record what it did by itself; they are
   * left out of a view unless the operator asks to see them.
   */
  owner: z.enum(THREAD_OWNER),
  kind: z.enum(TREE_NODE_KIND),
  label: z.string(),
  /** A thread's state, a session's state, or running / finished for a sub-agent. */
  state: z.string(),
  /** What it is on, in a line; null when it has not said. */
  detail: z.string().nullable(),
  /** What it is for; null when nobody has said, and for a thing Mycroft did or a tool call. */
  purpose: z.enum(AGENT_PURPOSE).nullable(),
  /** What it runs on and where, in a line: model, effort, node, project, as far as each is known. */
  meta: z.string().nullable(),
  startedAt: z.coerce.date(),
  endedAt: z.coerce.date().nullable(),
  /**
   * How many tool calls it is known to have made. Nought for a thread, and for
   * a session or sub-agent whose model or harness does not report them: that
   * is then as far down as it can be followed.
   */
  commands: z.number().int(),
});
export type TreeNode = z.infer<typeof TreeNodeSchema>;

export const TreeLinkSchema = z.object({
  from: z.string(),
  to: z.string(),
  kind: z.enum(TREE_LINK_KIND),
  /** For a split: whether the parent waits. */
  relation: z.enum(THREAD_RELATION).nullable(),
  /** For messages: how many were sent. For `acted_on`: how many things Mycroft did for that thread. */
  count: z.number().int(),
});
export type TreeLink = z.infer<typeof TreeLinkSchema>;

export const ThreadTreeSchema = z.object({
  nodes: z.array(TreeNodeSchema),
  links: z.array(TreeLinkSchema),
});
export type ThreadTree = z.infer<typeof ThreadTreeSchema>;

/** The tool calls of one session or sub-agent in the tree, newest first. */
export const TreeCommandsQuerySchema = z.object({
  node: z.string().regex(/^(t\d+|s\d+|a\d+-.+)$/),
});
export const TreeCommandSchema = z.object({
  key: z.string(),
  at: z.coerce.date(),
  /** The tool. */
  name: z.string(),
  /** What it was given, in a line: the command, the file, the search. */
  summary: z.string(),
  /** Null when the source does not say how the call ended. */
  failed: z.boolean().nullable(),
  durationMs: z.number().nullable(),
});
export type TreeCommand = z.infer<typeof TreeCommandSchema>;
export const TreeCommandsSchema = z.object({ items: z.array(TreeCommandSchema) });
export type TreeCommands = z.infer<typeof TreeCommandsSchema>;

export const THREAD_SAID = [
  'started',
  'sent',
  'noted',
  'queued',
  // A line typed to Mycroft itself, which it is still reading.
  'heard',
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
  /** For a line Mycroft is still reading: the line's own id, so the console can follow it to the thread it becomes. */
  entry_id: z.number().int().optional(),
});
export type ThreadSaid = z.infer<typeof ThreadSaidSchema>;
