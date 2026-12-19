import { AGENT_PURPOSE } from '../agentSession/agentSession.constants.js';
import { z } from 'zod';
import {
  RouteDecisionSchemaBase,
  RouteDecisionPublicSchemaBase,
  RouteDecisionCreateSchemaBase,
  RouteDecisionUpdateSchemaBase,
  RouteDecisionQuerySchemaBase,
} from './routeDecision.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. RouteDecisionSchemaBase.extend({...})).

export const RouteDecisionSchema = RouteDecisionSchemaBase;
export type RouteDecision = z.infer<typeof RouteDecisionSchema>;

export const RouteDecisionPublicSchema = RouteDecisionPublicSchemaBase;
export type RouteDecisionPublic = z.infer<typeof RouteDecisionPublicSchema>;

export const RouteDecisionCreateSchema = RouteDecisionCreateSchemaBase;
export type RouteDecisionCreate = z.infer<typeof RouteDecisionCreateSchema>;

export const RouteDecisionUpdateSchema = RouteDecisionUpdateSchemaBase;
export type RouteDecisionUpdate = z.infer<typeof RouteDecisionUpdateSchema>;

export const RouteDecisionQuerySchema = RouteDecisionQuerySchemaBase;
export type RouteDecisionQuery = z.infer<typeof RouteDecisionQuerySchema>;

// Asking the router which model should run a task. `body` is the task as the
// person wrote it.
export const RouteRequestSchema = z.object({
  body: z.string().min(1),
  project_id: z.number().int().optional(),
  /** What the work is for, when that is known: it decides which models are preferred. */
  purpose: z.enum(AGENT_PURPOSE).nullable().optional(),
});
export type RouteRequest = z.infer<typeof RouteRequestSchema>;

/** The router's answer: a model from the catalogue by name, and why. */
export const RouteSuggestionSchema = z.object({
  id: z.number().int(),
  model: z.string(),
  reason: z.string(),
  durationMs: z.number().int(),
});
export type RouteSuggestion = z.infer<typeof RouteSuggestionSchema>;
