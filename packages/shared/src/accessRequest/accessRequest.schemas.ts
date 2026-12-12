import type { z } from 'zod';
import {
  AccessRequestSchemaBase,
  AccessRequestPublicSchemaBase,
  AccessRequestCreateSchemaBase,
  AccessRequestUpdateSchemaBase,
  AccessRequestQuerySchemaBase,
} from './accessRequest.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. AccessRequestSchemaBase.extend({...})).

export const AccessRequestSchema = AccessRequestSchemaBase;
export type AccessRequest = z.infer<typeof AccessRequestSchema>;

export const AccessRequestPublicSchema = AccessRequestPublicSchemaBase;
export type AccessRequestPublic = z.infer<typeof AccessRequestPublicSchema>;

export const AccessRequestCreateSchema = AccessRequestCreateSchemaBase;
export type AccessRequestCreate = z.infer<typeof AccessRequestCreateSchema>;

export const AccessRequestUpdateSchema = AccessRequestUpdateSchemaBase;
export type AccessRequestUpdate = z.infer<typeof AccessRequestUpdateSchema>;

export const AccessRequestQuerySchema = AccessRequestQuerySchemaBase;
export type AccessRequestQuery = z.infer<typeof AccessRequestQuerySchema>;
