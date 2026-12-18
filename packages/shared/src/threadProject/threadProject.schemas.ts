import type { z } from 'zod';
import {
  ThreadProjectSchemaBase,
  ThreadProjectPublicSchemaBase,
  ThreadProjectCreateSchemaBase,
  ThreadProjectUpdateSchemaBase,
  ThreadProjectQuerySchemaBase,
} from './threadProject.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. ThreadProjectSchemaBase.extend({...})).

export const ThreadProjectSchema = ThreadProjectSchemaBase;
export type ThreadProject = z.infer<typeof ThreadProjectSchema>;

export const ThreadProjectPublicSchema = ThreadProjectPublicSchemaBase;
export type ThreadProjectPublic = z.infer<typeof ThreadProjectPublicSchema>;

export const ThreadProjectCreateSchema = ThreadProjectCreateSchemaBase;
export type ThreadProjectCreate = z.infer<typeof ThreadProjectCreateSchema>;

export const ThreadProjectUpdateSchema = ThreadProjectUpdateSchemaBase;
export type ThreadProjectUpdate = z.infer<typeof ThreadProjectUpdateSchema>;

export const ThreadProjectQuerySchema = ThreadProjectQuerySchemaBase;
export type ThreadProjectQuery = z.infer<typeof ThreadProjectQuerySchema>;
