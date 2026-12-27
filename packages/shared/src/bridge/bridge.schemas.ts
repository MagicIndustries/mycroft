import { z } from 'zod';
import { DECISION_SCOPE } from '../decision/decision.constants.js';
import { THREAD_RELATION } from '../thread/thread.constants.js';
import { AGENT_PURPOSE } from '../agentSession/agentSession.constants.js';
import { BRIDGE_DELIVERY } from './bridge.constants.js';
import {
  AGENT_SESSION_LAUNCH,
  AGENT_SESSION_STATE,
} from '../agentSession/agentSession.constants.js';

// The bridge is how an agent session on a machine talks to Mycroft: the
// session's lifecycle hooks post here, and its bus tools send and report here.

/** A Claude Code hook payload. Its shape is Claude Code's, not ours, so it is kept whole. */
export const BridgeHookBodySchema = z.record(z.string(), z.unknown());
/** What the hook should do next, in Claude Code's hook-output shape. `{}` means carry on. */
export const BridgeHookResultSchema = z.record(z.string(), z.unknown());

export const BridgeSendSchema = z.object({
  /** A session's external id, an id prefix, or its title. */
  to: z.string().min(1),
  /** The sending session's external id; absent when the orchestrator sends. */
  from: z.string().min(1).optional(),
  text: z.string().min(1),
});

export const BridgeSendResultSchema = z.object({
  to: z.string(),
  /** held/working: lands at the end of the current turn. woken: session restarted with it. queued: waits for the session's next prompt. */
  how: z.enum(BRIDGE_DELIVERY),
});

export const BridgeReportSchema = z.object({
  kind: z.enum(['message', 'result']),
  from: z.string().min(1),
  text: z.string().min(1),
});
export const BridgeReportResultSchema = z.object({ id: z.number().int() });

/** A session's own line on where its work stands, for its handover. */
export const BridgeNoteSchema = z.object({
  from: z.string().min(1),
  text: z.string().min(1).max(500),
});
export type BridgeNote = z.infer<typeof BridgeNoteSchema>;

/** A session's bus tools announcing that they are connected. */
export const BridgeHelloSchema = z.object({ sessionId: z.string().min(1) });

export const BridgeSessionSchema = z.object({
  id: z.string(),
  title: z.string(),
  cwd: z.string(),
  state: z.enum(AGENT_SESSION_STATE),
  launch: z.enum(AGENT_SESSION_LAUNCH),
});

export type BridgeHookBody = z.infer<typeof BridgeHookBodySchema>;
export type BridgeHookResult = z.infer<typeof BridgeHookResultSchema>;
export type BridgeSend = z.infer<typeof BridgeSendSchema>;
export type BridgeSendResult = z.infer<typeof BridgeSendResultSchema>;
export type BridgeReport = z.infer<typeof BridgeReportSchema>;
export type BridgeSession = z.infer<typeof BridgeSessionSchema>;

/** A session asking what outside access it has. */
export const BridgeAccessListSchema = z.object({ from: z.string().min(1) });

export const BridgeAccessItemSchema = z.object({
  secret: z.string(),
  service: z.string(),
  level: z.string(),
  environment: z.string(),
  description: z.string().nullable(),
  granted: z.boolean(),
});

/** A session asking for a secret it does not hold. */
export const BridgeAccessAskSchema = z.object({
  from: z.string().min(1),
  secret: z.string().min(1),
  reason: z.string().min(1).max(500),
});
export type BridgeAccessAsk = z.infer<typeof BridgeAccessAskSchema>;

/** A session asking Mycroft to run a command with a secret it has been granted. */
export const BridgeAccessRunSchema = z.object({
  from: z.string().min(1),
  secret: z.string().min(1),
  /** The environment variable the command reads the value from. */
  env: z.string().regex(/^[A-Z][A-Z0-9_]*$/, 'An environment variable name in capitals'),
  command: z.string().min(1),
});
export type BridgeAccessRun = z.infer<typeof BridgeAccessRunSchema>;

export const BridgeAccessAnswerSchema = z.object({ ok: z.boolean(), text: z.string() });
export type BridgeAccessAnswer = z.infer<typeof BridgeAccessAnswerSchema>;

/** A session asking which instruction parts it can read, and for one of them. */
export const BridgePartsListSchema = z.object({ from: z.string().min(1) });
export const BridgePartItemSchema = z.object({
  name: z.string(),
  title: z.string(),
  kind: z.string(),
  layer: z.string(),
  summary: z.string().nullable(),
  version: z.number().int(),
});
export const BridgePartReadSchema = z.object({ from: z.string().min(1), name: z.string().min(1) });
export type BridgePartRead = z.infer<typeof BridgePartReadSchema>;

/** A session saying a line of work has left its thread's scope and should be a thread of its own. */
export const BridgeSplitProposeSchema = z.object({
  from: z.string().min(1),
  title: z.string().trim().min(1).max(80),
  /** Why it does not belong in this thread. */
  reason: z.string().trim().min(1).max(1000),
  relation: z.enum(THREAD_RELATION),
  /** The prompt the new thread starts with. */
  ask: z.string().trim().min(1),
  /** The model the new thread should run on, by its name in the catalogue; left out for the parent's. */
  model: z.string().trim().min(1).max(100).optional(),
  /** What the new thread's work is for, when the session says. */
  purpose: z.enum(AGENT_PURPOSE).optional(),
  /**
   * True when the proposing session will carry on the work itself with the
   * result: it is then woken for it. Otherwise the result goes to the operator
   * and reaches the session with its next turn.
   */
  continue_with_result: z.boolean().optional(),
});
export type BridgeSplitPropose = z.infer<typeof BridgeSplitProposeSchema>;

/** One step of a plan, as a session drafts it. */
export const BridgePlanStepSchema = z.object({
  /** A short name other steps use to depend on this one: letters, digits, - or _. */
  key: z.string().trim().min(1).max(64),
  title: z.string().trim().min(1).max(80),
  /** The full prompt the step's thread starts with. */
  ask: z.string().trim().min(1),
  /** The keys of the steps that must be done before this one starts. */
  depends_on: z.array(z.string().trim().min(1).max(64)).max(50).optional(),
  purpose: z.enum(AGENT_PURPOSE).optional(),
  model: z.string().trim().min(1).max(64).optional(),
});
export type BridgePlanStep = z.infer<typeof BridgePlanStepSchema>;

/** A session laying out its thread's work as steps that Mycroft runs. */
export const BridgePlanProposeSchema = z.object({
  from: z.string().min(1),
  /** Why the work is split this way, in a sentence the operator will read. */
  reason: z.string().trim().min(1).max(1000),
  steps: z.array(BridgePlanStepSchema).min(1).max(50),
  /** The thread that holds the plan puts the steps' work together into one result (one pull request). */
  combined: z.boolean().optional(),
});
export type BridgePlanPropose = z.infer<typeof BridgePlanProposeSchema>;

/** A session changing its thread's running plan. */
export const BridgePlanAmendSchema = z.object({
  from: z.string().min(1),
  /** New steps; they may depend on steps already in the plan. */
  add: z.array(BridgePlanStepSchema).max(50).optional(),
  /** Steps to drop: a waiting one never starts, a started one's thread is closed. */
  cancel: z.array(z.string().trim().min(1).max(64)).max(50).optional(),
  /** Failed or cancelled steps to run again, with a new ask when given. */
  retry: z
    .array(
      z.object({ key: z.string().trim().min(1).max(64), ask: z.string().trim().min(1).optional() }),
    )
    .max(50)
    .optional(),
});
export type BridgePlanAmend = z.infer<typeof BridgePlanAmendSchema>;

/** A session asking for work in another project, and the session doing it reporting back. */
export const BridgePartProposeSchema = z.object({
  from: z.string().min(1),
  name: z.string().trim().min(1).max(200),
  body: z.string().min(1),
  /** Why: what was wrong or missing, and how the session found out. */
  note: z.string().min(1).max(2000),
  title: z.string().max(200).optional(),
  summary: z.string().max(500).optional(),
  kind: z.enum(['rule', 'notes', 'reference', 'skill', 'agent', 'playbook']).optional(),
});
export type BridgePartPropose = z.infer<typeof BridgePartProposeSchema>;
export const BridgeDeployAskSchema = z.object({
  from: z.string().min(1),
  target: z.string().trim().min(1),
  ref: z.string().trim().min(1).max(200),
  reason: z.string().min(1).max(1000),
});
export type BridgeDeployAsk = z.infer<typeof BridgeDeployAskSchema>;
export const BridgeDeployStatusSchema = z.object({
  from: z.string().min(1),
  id: z.coerce.number().int(),
});
export const BridgeDecisionSchema = z.object({
  from: z.string().min(1),
  title: z.string().trim().min(1).max(200),
  kind: z.enum([
    'architecture',
    'rule',
    'preference',
    'instruction',
    'product',
    'process',
    'assumption',
  ]),
  /** How far the session thinks it should apply; it is held to the narrowest until the operator widens it. */
  scope: z.enum(DECISION_SCOPE).optional(),
  decision: z.string().min(1),
  context: z.string().optional(),
  consequences: z.string().optional(),
  source: z.string().max(500).optional(),
});
export type BridgeDecision = z.infer<typeof BridgeDecisionSchema>;
/** A session saying how it resolved a merge conflict. */
export const BridgeConflictReportSchema = z.object({
  from: z.string().min(1),
  conflict: z.coerce.number().int().optional(),
  kept: z.enum(['both', 'ours', 'theirs', 'mixed']),
  what: z.string().trim().min(1),
  why: z.string().trim().min(1),
  operatorSaid: z.string().optional(),
});
export type BridgeConflictReport = z.infer<typeof BridgeConflictReportSchema>;
/** A session asking which side of a merge conflict should give way. */
export const BridgeConflictAskSchema = z.object({
  from: z.string().min(1),
  conflict: z.coerce.number().int().optional(),
  question: z.string().trim().min(1),
  ours: z.string().trim().min(1),
  theirs: z.string().trim().min(1),
});
export type BridgeConflictAsk = z.infer<typeof BridgeConflictAskSchema>;
export const BridgeWorkProjectsSchema = z.object({ from: z.string().min(1) });
export const BridgeWorkProjectSchema = z.object({
  project: z.string(),
  description: z.string().nullable(),
  needsApproval: z.boolean(),
});
export const BridgeWorkAskSchema = z.object({
  from: z.string().min(1),
  project: z.string().min(1),
  title: z.string().min(1).max(200),
  body: z.string().min(1),
});
export type BridgeWorkAsk = z.infer<typeof BridgeWorkAskSchema>;
export const BridgeWorkFinishSchema = z.object({
  from: z.string().min(1),
  id: z.coerce.number().int(),
  result: z.string().min(1),
  failed: z.boolean().optional(),
});
export type BridgeWorkFinish = z.infer<typeof BridgeWorkFinishSchema>;
