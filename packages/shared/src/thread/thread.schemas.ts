import type { z } from 'zod';
import {
  ThreadSchemaBase,
  ThreadPublicSchemaBase,
  ThreadCreateSchemaBase,
  ThreadQuerySchemaBase,
} from './thread.schemas.base.js';
import { updateOf } from '../updateOf.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. ThreadSchemaBase.extend({...})).

export const ThreadSchema = ThreadSchemaBase;
export type Thread = z.infer<typeof ThreadSchema>;

export const ThreadPublicSchema = ThreadPublicSchemaBase;
export type ThreadPublic = z.infer<typeof ThreadPublicSchema>;

export const ThreadCreateSchema = ThreadCreateSchemaBase;
export type ThreadCreate = z.infer<typeof ThreadCreateSchema>;

// Not the generated base: that one writes defaults over fields a PATCH left out.
export const ThreadUpdateSchema = updateOf(ThreadCreateSchemaBase);
export type ThreadUpdate = z.infer<typeof ThreadUpdateSchema>;

export const ThreadQuerySchema = ThreadQuerySchemaBase;
export type ThreadQuery = z.infer<typeof ThreadQuerySchema>;
