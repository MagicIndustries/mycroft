import { z } from 'zod';
import { BRIDGE_DELIVERY } from '../bridge/bridge.constants.js';
import { AGENT_PURPOSE, SESSION_PERMISSIONS } from './agentSession.constants.js';
import { PARKED_ITEM_STATUS, PARKED_ITEM_TRIGGER } from '../parkedItem/parkedItem.constants.js';
import {
  AgentSessionSchemaBase,
  AgentSessionPublicSchemaBase,
  AgentSessionCreateSchemaBase,
  AgentSessionQuerySchemaBase,
} from './agentSession.schemas.base.js';
import { updateOf } from '../updateOf.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. AgentSessionSchemaBase.extend({...})).

export const AgentSessionSchema = AgentSessionSchemaBase;
export type AgentSession = z.infer<typeof AgentSessionSchema>;

export const AgentSessionPublicSchema = AgentSessionPublicSchemaBase;
export type AgentSessionPublic = z.infer<typeof AgentSessionPublicSchema>;

export const AgentSessionCreateSchema = AgentSessionCreateSchemaBase;
export type AgentSessionCreate = z.infer<typeof AgentSessionCreateSchema>;

// Not the generated base: that one writes defaults over fields a PATCH left out.
export const AgentSessionUpdateSchema = updateOf(AgentSessionCreateSchemaBase);
export type AgentSessionUpdate = z.infer<typeof AgentSessionUpdateSchema>;

export const AgentSessionQuerySchema = AgentSessionQuerySchemaBase;
export type AgentSessionQuery = z.infer<typeof AgentSessionQuerySchema>;

// ---- the control surface's view of a session ----

export const SESSION_TIMELINE_KIND = [
  'prompt',
  'reply',
  'received',
  'sent',
  'report',
  'lifecycle',
] as const;

export const SessionTimelineItemSchema = z.object({
  /** Stable across refetches: the source row's kind and id. */
  key: z.string(),
  at: z.coerce.date(),
  kind: z.enum(SESSION_TIMELINE_KIND),
  text: z.string(),
  /** The other party of a bus message; null for the session's own prompts and replies. */
  peer: z.string().nullable(),
});
/** A parked note as the session screen shows it. */
export const ParkedNoteSchema = z.object({
  id: z.number().int(),
  note: z.string(),
  trigger: z.enum(PARKED_ITEM_TRIGGER),
  status: z.enum(PARKED_ITEM_STATUS),
});

export const SessionTimelineSchema = z.object({
  session: AgentSessionSchema,
  items: z.array(SessionTimelineItemSchema),
  /** What is parked on this session and not yet dealt with. */
  parked: z.array(ParkedNoteSchema),
});
export type SessionTimeline = z.infer<typeof SessionTimelineSchema>;

// The cap is the framework's own list ceiling (generated query schemas stop at
// 200), not a figure tuned for timelines; older history needs paging, which
// this does not do yet.
export const SessionTimelineQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(200),
});

export const SessionSendSchema = z.object({ text: z.string().min(1) });
export type SessionSend = z.infer<typeof SessionSendSchema>;
export const SessionSendResultSchema = z.object({ how: z.enum(BRIDGE_DELIVERY) });

// Starting a session from the control surface: a project to work in, a model,
// and the first thing to ask it. `body` is the opening prompt.
export const SessionStartSchema = z.object({
  project_id: z.number().int(),
  /** The session's name on the bus; one is made from the project's name when absent. */
  title: z.string().min(1).max(80).optional(),
  /** Which of the project's folders to work in; its first one when absent. */
  folder_id: z.number().int().optional(),
  /** A short, lasting label for what this session is for. */
  task: z.string().min(1).max(200).optional(),
  /** 'auto', 'default', or the name of a model in the catalogue. */
  model: z.string().min(1).max(80),
  /** Absent means 'inherit'. Only Claude Code sessions have permissions to ask for. */
  permissions: z.enum(SESSION_PERMISSIONS).optional(),
  /** The thread this session is started for, when it is started for one. */
  thread_id: z.number().int().optional(),
  /** What it is for, when whoever starts it says. */
  purpose: z.enum(AGENT_PURPOSE).nullable().optional(),
  body: z.string().min(1),
});
export type SessionStart = z.infer<typeof SessionStartSchema>;
export const SessionStartResultSchema = z.object({
  title: z.string(),
  /** The model it was started on: a catalogue name, or 'default'. */
  model: z.string(),
  /** Why the router chose it; null when a person chose. */
  reason: z.string().nullable(),
});
export type SessionStartResult = z.infer<typeof SessionStartResultSchema>;

// ---- the board, and what needs the operator ----

/** The facts a handover is built from; see the domain's handover module. */
export const HandoverFactsSchema = z.object({
  lastAsk: z.string().nullable(),
  lastSaid: z.string().nullable(),
  branch: z.string().nullable(),
  /** The repo's page on the web, from its remote; absent in a handover made before this was kept. */
  repoUrl: z.string().nullable().optional(),
  commits: z.array(z.string()),
  uncommitted: z.number().int().nullable(),
});
export type HandoverFacts = z.infer<typeof HandoverFactsSchema>;

/** A session as the board shows it: the record, and when this person last opened it. */
export const BoardSessionSchema = AgentSessionSchema.extend({
  seenAt: z.coerce.date().nullable(),
});
export type BoardSession = z.infer<typeof BoardSessionSchema>;

// The three classes of the queue, most pressing first. 'blocked' is work that
// cannot go on until a person acts; 'waiting' is a question or a failure;
// 'parked' is something the operator asked to be brought back.
export const NEED_CLASS = ['blocked', 'waiting', 'parked'] as const;
export type NeedClass = (typeof NEED_CLASS)[number];

export const NeedItemSchema = z.object({
  /** Stable across refetches. */
  key: z.string(),
  class: z.enum(NEED_CLASS),
  session_id: z.number().int(),
  title: z.string(),
  /** Why it is in the queue, in words. */
  reason: z.string(),
  /** The question, the failure, or the operator's own parked note. */
  detail: z.string().nullable(),
  since: z.coerce.date(),
  /** Set for a parked item, so it can be marked done. */
  parked_id: z.number().int().nullable(),
  /** Set when the session is waiting on the console to allow or deny something. */
  approval_id: z.number().int().nullable(),
  /** Set when a session has asked for a secret it does not hold. */
  access_id: z.number().int().nullable(),
  /** Set when a session has asked for work in a project that wants the operator's yes first. */
  work_id: z.number().int().nullable(),
  /** Set when a session has proposed a change to an instruction part. */
  proposal_id: z.number().int().nullable(),
  /** Set when a session has asked for a deployment that waits for the operator. */
  deploy_id: z.number().int().nullable(),
});
export type NeedItem = z.infer<typeof NeedItemSchema>;

export const BoardSchema = z.object({
  sessions: z.array(BoardSessionSchema),
  /** Ordered: by class, then longest waiting first. The first one is the suggested next. */
  needs: z.array(NeedItemSchema),
});
export type Board = z.infer<typeof BoardSchema>;

export const SessionSeenResultSchema = z.object({
  /** When this person last opened the session before now; null the first time. */
  previous: z.coerce.date().nullable(),
});

/** "Come back to this": a note to self, and the event that brings it back. */
export const SessionParkSchema = z.object({
  note: z.string().min(1).max(500),
  trigger: z.enum(PARKED_ITEM_TRIGGER),
});
export type SessionPark = z.infer<typeof SessionParkSchema>;

/** The operator's answer to something a session asked permission to do. */
export const ApprovalDecideSchema = z.object({
  decision: z.enum(['allow', 'deny']),
  /** Told to the session when it is denied. */
  message: z.string().max(500).optional(),
});
export type ApprovalDecide = z.infer<typeof ApprovalDecideSchema>;
export const ApprovalDecidedSchema = z.object({
  id: z.number().int(),
  status: z.string(),
});

/** The operator asking a project for work from the console. */
export const WorkAskSchema = z.object({
  project_id: z.number().int(),
  title: z.string().min(1).max(200),
  body: z.string().min(1),
});
export type WorkAsk = z.infer<typeof WorkAskSchema>;

/** The operator deploying from the console. */
export const DeployAskSchema = z.object({
  target_id: z.number().int(),
  /** A branch or tag that is pushed. */
  ref: z.string().trim().min(1).max(200),
});
export type DeployAsk = z.infer<typeof DeployAskSchema>;

/** What a deployment would run: shown before anything does. */
export const DeployPlanSchema = z.object({
  steps: z.array(
    z.object({
      title: z.string(),
      command: z.string(),
      secrets: z.array(z.string()),
      always: z.boolean(),
    }),
  ),
});
export type DeployPlan = z.infer<typeof DeployPlanSchema>;
