import type { z } from 'zod';
import {
  ThreadNudgeSchemaBase,
  ThreadNudgePublicSchemaBase,
  ThreadNudgeCreateSchemaBase,
  ThreadNudgeUpdateSchemaBase,
  ThreadNudgeQuerySchemaBase,
} from './threadNudge.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. ThreadNudgeSchemaBase.extend({...})).

export const ThreadNudgeSchema = ThreadNudgeSchemaBase;
export type ThreadNudge = z.infer<typeof ThreadNudgeSchema>;

export const ThreadNudgePublicSchema = ThreadNudgePublicSchemaBase;
export type ThreadNudgePublic = z.infer<typeof ThreadNudgePublicSchema>;

export const ThreadNudgeCreateSchema = ThreadNudgeCreateSchemaBase;
export type ThreadNudgeCreate = z.infer<typeof ThreadNudgeCreateSchema>;

export const ThreadNudgeUpdateSchema = ThreadNudgeUpdateSchemaBase;
export type ThreadNudgeUpdate = z.infer<typeof ThreadNudgeUpdateSchema>;

export const ThreadNudgeQuerySchema = ThreadNudgeQuerySchemaBase;
export type ThreadNudgeQuery = z.infer<typeof ThreadNudgeQuerySchema>;
