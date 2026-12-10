import { z } from 'zod';
import { BRIDGE_DELIVERY } from '../bridge/bridge.constants.js';
import {
  AgentSessionSchemaBase,
  AgentSessionPublicSchemaBase,
  AgentSessionCreateSchemaBase,
  AgentSessionUpdateSchemaBase,
  AgentSessionQuerySchemaBase,
} from './agentSession.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. AgentSessionSchemaBase.extend({...})).

export const AgentSessionSchema = AgentSessionSchemaBase;
export type AgentSession = z.infer<typeof AgentSessionSchema>;

export const AgentSessionPublicSchema = AgentSessionPublicSchemaBase;
export type AgentSessionPublic = z.infer<typeof AgentSessionPublicSchema>;

export const AgentSessionCreateSchema = AgentSessionCreateSchemaBase;
export type AgentSessionCreate = z.infer<typeof AgentSessionCreateSchema>;

export const AgentSessionUpdateSchema = AgentSessionUpdateSchemaBase;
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
export const SessionTimelineSchema = z.object({
  session: AgentSessionSchema,
  items: z.array(SessionTimelineItemSchema),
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
