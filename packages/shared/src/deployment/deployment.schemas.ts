import type { z } from 'zod';
import {
  DeploymentSchemaBase,
  DeploymentPublicSchemaBase,
  DeploymentCreateSchemaBase,
  DeploymentUpdateSchemaBase,
  DeploymentQuerySchemaBase,
} from './deployment.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. DeploymentSchemaBase.extend({...})).

export const DeploymentSchema = DeploymentSchemaBase;
export type Deployment = z.infer<typeof DeploymentSchema>;

export const DeploymentPublicSchema = DeploymentPublicSchemaBase;
export type DeploymentPublic = z.infer<typeof DeploymentPublicSchema>;

export const DeploymentCreateSchema = DeploymentCreateSchemaBase;
export type DeploymentCreate = z.infer<typeof DeploymentCreateSchema>;

export const DeploymentUpdateSchema = DeploymentUpdateSchemaBase;
export type DeploymentUpdate = z.infer<typeof DeploymentUpdateSchema>;

export const DeploymentQuerySchema = DeploymentQuerySchemaBase;
export type DeploymentQuery = z.infer<typeof DeploymentQuerySchema>;
