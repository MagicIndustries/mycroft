import type { z } from 'zod';
import {
  ThreadBriefSchemaBase,
  ThreadBriefPublicSchemaBase,
  ThreadBriefCreateSchemaBase,
  ThreadBriefUpdateSchemaBase,
  ThreadBriefQuerySchemaBase,
} from './threadBrief.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. ThreadBriefSchemaBase.extend({...})).

export const ThreadBriefSchema = ThreadBriefSchemaBase;
export type ThreadBrief = z.infer<typeof ThreadBriefSchema>;

export const ThreadBriefPublicSchema = ThreadBriefPublicSchemaBase;
export type ThreadBriefPublic = z.infer<typeof ThreadBriefPublicSchema>;

export const ThreadBriefCreateSchema = ThreadBriefCreateSchemaBase;
export type ThreadBriefCreate = z.infer<typeof ThreadBriefCreateSchema>;

export const ThreadBriefUpdateSchema = ThreadBriefUpdateSchemaBase;
export type ThreadBriefUpdate = z.infer<typeof ThreadBriefUpdateSchema>;

export const ThreadBriefQuerySchema = ThreadBriefQuerySchemaBase;
export type ThreadBriefQuery = z.infer<typeof ThreadBriefQuerySchema>;
