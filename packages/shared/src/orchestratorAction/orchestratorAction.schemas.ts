import type { z } from 'zod';
import {
  OrchestratorActionSchemaBase,
  OrchestratorActionPublicSchemaBase,
  OrchestratorActionCreateSchemaBase,
  OrchestratorActionUpdateSchemaBase,
  OrchestratorActionQuerySchemaBase,
} from './orchestratorAction.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. OrchestratorActionSchemaBase.extend({...})).

export const OrchestratorActionSchema = OrchestratorActionSchemaBase;
export type OrchestratorAction = z.infer<typeof OrchestratorActionSchema>;

export const OrchestratorActionPublicSchema = OrchestratorActionPublicSchemaBase;
export type OrchestratorActionPublic = z.infer<typeof OrchestratorActionPublicSchema>;

export const OrchestratorActionCreateSchema = OrchestratorActionCreateSchemaBase;
export type OrchestratorActionCreate = z.infer<typeof OrchestratorActionCreateSchema>;

export const OrchestratorActionUpdateSchema = OrchestratorActionUpdateSchemaBase;
export type OrchestratorActionUpdate = z.infer<typeof OrchestratorActionUpdateSchema>;

export const OrchestratorActionQuerySchema = OrchestratorActionQuerySchemaBase;
export type OrchestratorActionQuery = z.infer<typeof OrchestratorActionQuerySchema>;
