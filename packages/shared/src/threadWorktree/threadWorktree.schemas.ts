import type { z } from 'zod';
import {
  ThreadWorktreeSchemaBase,
  ThreadWorktreePublicSchemaBase,
  ThreadWorktreeCreateSchemaBase,
  ThreadWorktreeUpdateSchemaBase,
  ThreadWorktreeQuerySchemaBase,
} from './threadWorktree.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. ThreadWorktreeSchemaBase.extend({...})).

export const ThreadWorktreeSchema = ThreadWorktreeSchemaBase;
export type ThreadWorktree = z.infer<typeof ThreadWorktreeSchema>;

export const ThreadWorktreePublicSchema = ThreadWorktreePublicSchemaBase;
export type ThreadWorktreePublic = z.infer<typeof ThreadWorktreePublicSchema>;

export const ThreadWorktreeCreateSchema = ThreadWorktreeCreateSchemaBase;
export type ThreadWorktreeCreate = z.infer<typeof ThreadWorktreeCreateSchema>;

export const ThreadWorktreeUpdateSchema = ThreadWorktreeUpdateSchemaBase;
export type ThreadWorktreeUpdate = z.infer<typeof ThreadWorktreeUpdateSchema>;

export const ThreadWorktreeQuerySchema = ThreadWorktreeQuerySchemaBase;
export type ThreadWorktreeQuery = z.infer<typeof ThreadWorktreeQuerySchema>;
