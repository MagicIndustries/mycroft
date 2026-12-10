import type { z } from 'zod';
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
