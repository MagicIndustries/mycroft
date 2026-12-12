import type { z } from 'zod';
import {
  WorkRequestSchemaBase,
  WorkRequestPublicSchemaBase,
  WorkRequestCreateSchemaBase,
  WorkRequestUpdateSchemaBase,
  WorkRequestQuerySchemaBase,
} from './workRequest.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. WorkRequestSchemaBase.extend({...})).

export const WorkRequestSchema = WorkRequestSchemaBase;
export type WorkRequest = z.infer<typeof WorkRequestSchema>;

export const WorkRequestPublicSchema = WorkRequestPublicSchemaBase;
export type WorkRequestPublic = z.infer<typeof WorkRequestPublicSchema>;

export const WorkRequestCreateSchema = WorkRequestCreateSchemaBase;
export type WorkRequestCreate = z.infer<typeof WorkRequestCreateSchema>;

export const WorkRequestUpdateSchema = WorkRequestUpdateSchemaBase;
export type WorkRequestUpdate = z.infer<typeof WorkRequestUpdateSchema>;

export const WorkRequestQuerySchema = WorkRequestQuerySchemaBase;
export type WorkRequestQuery = z.infer<typeof WorkRequestQuerySchema>;
