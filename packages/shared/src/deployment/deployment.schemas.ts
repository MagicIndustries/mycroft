import { z } from 'zod';
import {
  DeploymentSchemaBase,
  DeploymentPublicSchemaBase,
  DeploymentCreateSchemaBase,
  DeploymentUpdateSchemaBase,
  DeploymentQuerySchemaBase,
} from './deployment.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. DeploymentSchemaBase.extend({...})).

const own = {
  thread_id: z.number().int().nullable(),
  url: z.string().nullable(),
};

export const DeploymentSchema = DeploymentSchemaBase.extend(own);
export type Deployment = z.infer<typeof DeploymentSchema>;

export const DeploymentPublicSchema = DeploymentPublicSchemaBase.extend(own);
export type DeploymentPublic = z.infer<typeof DeploymentPublicSchema>;

export const DeploymentCreateSchema = DeploymentCreateSchemaBase.extend({
  thread_id: own.thread_id.default(null),
  url: own.url.default(null),
});
export type DeploymentCreate = z.infer<typeof DeploymentCreateSchema>;

export const DeploymentUpdateSchema = DeploymentUpdateSchemaBase.extend({
  thread_id: own.thread_id.optional(),
  url: own.url.optional(),
});
export type DeploymentUpdate = z.infer<typeof DeploymentUpdateSchema>;

export const DeploymentQuerySchema = DeploymentQuerySchemaBase;
export type DeploymentQuery = z.infer<typeof DeploymentQuerySchema>;
