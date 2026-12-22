// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { AGENT_PURPOSE, AGENT_SESSION_KIND, AGENT_SESSION_LAUNCH, AGENT_SESSION_NEEDS, AGENT_SESSION_STATE, AGENT_STARTED_BY } from './agentSession.constants.js';

export const AgentSessionSchemaBase = z.object({
  id: z.number().int(),
  externalId: z.string(),
  title: z.string(),
  cwd: z.string(),
  kind: z.enum(AGENT_SESSION_KIND),
  launch: z.enum(AGENT_SESSION_LAUNCH),
  state: z.enum(AGENT_SESSION_STATE),
  machine_id: z.number().int().nullable(),
  lastMessage: z.string().nullable(),
  awaitingReply: z.boolean().default(false),
  lastSeenAt: z.coerce.date().nullable(),
  project_id: z.number().int().nullable(),
  task: z.string().nullable(),
  thread_id: z.number().int().nullable(),
  model: z.string().nullable(),
  permissionMode: z.string().nullable(),
  note: z.string().nullable(),
  handover: z.unknown().nullable(),
  needs: z.enum(AGENT_SESSION_NEEDS).default('nothing'),
  needsNote: z.string().nullable(),
  needsSince: z.coerce.date().nullable(),
  stateSince: z.coerce.date().nullable(),
  position: z.number().int().default(0),
  archived: z.boolean().default(false),
  modelSeen: z.string().nullable(),
  effort: z.string().nullable(),
  asleep: z.boolean().default(false),
  tokensInput: z.number().int().default(0),
  tokensCacheWrite: z.number().int().default(0),
  tokensCacheRead: z.number().int().default(0),
  tokensOutput: z.number().int().default(0),
  modelCalls: z.number().int().default(0),
  purpose: z.enum(AGENT_PURPOSE).nullable(),
  startedBy: z.enum(AGENT_STARTED_BY).nullable(),
  parent_session_id: z.number().int().nullable(),
  account_id: z.number().int().nullable(),
  contextTokens: z.number().int().default(0),
  replaces_session_id: z.number().int().nullable(),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const AgentSessionPublicSchemaBase = AgentSessionSchemaBase.pick({
  id: true,
});

export const AgentSessionCreateSchemaBase = AgentSessionSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const AgentSessionUpdateSchemaBase = AgentSessionCreateSchemaBase.partial();

export const AgentSessionQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'title', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
