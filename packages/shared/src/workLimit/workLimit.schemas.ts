import type { z } from 'zod';
import {
  WorkLimitSchemaBase,
  WorkLimitPublicSchemaBase,
  WorkLimitCreateSchemaBase,
  WorkLimitUpdateSchemaBase,
  WorkLimitQuerySchemaBase,
} from './workLimit.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. WorkLimitSchemaBase.extend({...})).

export const WorkLimitSchema = WorkLimitSchemaBase;
export type WorkLimit = z.infer<typeof WorkLimitSchema>;

export const WorkLimitPublicSchema = WorkLimitPublicSchemaBase;
export type WorkLimitPublic = z.infer<typeof WorkLimitPublicSchema>;

export const WorkLimitCreateSchema = WorkLimitCreateSchemaBase;
export type WorkLimitCreate = z.infer<typeof WorkLimitCreateSchema>;

export const WorkLimitUpdateSchema = WorkLimitUpdateSchemaBase;
export type WorkLimitUpdate = z.infer<typeof WorkLimitUpdateSchema>;

export const WorkLimitQuerySchema = WorkLimitQuerySchemaBase;
export type WorkLimitQuery = z.infer<typeof WorkLimitQuerySchema>;
