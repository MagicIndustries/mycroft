import type { z } from 'zod';
import {
  DeployTargetSchemaBase,
  DeployTargetPublicSchemaBase,
  DeployTargetCreateSchemaBase,
  DeployTargetUpdateSchemaBase,
  DeployTargetQuerySchemaBase,
} from './deployTarget.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. DeployTargetSchemaBase.extend({...})).

export const DeployTargetSchema = DeployTargetSchemaBase;
export type DeployTarget = z.infer<typeof DeployTargetSchema>;

export const DeployTargetPublicSchema = DeployTargetPublicSchemaBase;
export type DeployTargetPublic = z.infer<typeof DeployTargetPublicSchema>;

export const DeployTargetCreateSchema = DeployTargetCreateSchemaBase;
export type DeployTargetCreate = z.infer<typeof DeployTargetCreateSchema>;

export const DeployTargetUpdateSchema = DeployTargetUpdateSchemaBase;
export type DeployTargetUpdate = z.infer<typeof DeployTargetUpdateSchema>;

export const DeployTargetQuerySchema = DeployTargetQuerySchemaBase;
export type DeployTargetQuery = z.infer<typeof DeployTargetQuerySchema>;
