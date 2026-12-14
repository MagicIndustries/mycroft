import type { z } from 'zod';
import {
  ThreadEntrySchemaBase,
  ThreadEntryPublicSchemaBase,
  ThreadEntryCreateSchemaBase,
  ThreadEntryUpdateSchemaBase,
  ThreadEntryQuerySchemaBase,
} from './threadEntry.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. ThreadEntrySchemaBase.extend({...})).

export const ThreadEntrySchema = ThreadEntrySchemaBase;
export type ThreadEntry = z.infer<typeof ThreadEntrySchema>;

export const ThreadEntryPublicSchema = ThreadEntryPublicSchemaBase;
export type ThreadEntryPublic = z.infer<typeof ThreadEntryPublicSchema>;

export const ThreadEntryCreateSchema = ThreadEntryCreateSchemaBase;
export type ThreadEntryCreate = z.infer<typeof ThreadEntryCreateSchema>;

export const ThreadEntryUpdateSchema = ThreadEntryUpdateSchemaBase;
export type ThreadEntryUpdate = z.infer<typeof ThreadEntryUpdateSchema>;

export const ThreadEntryQuerySchema = ThreadEntryQuerySchemaBase;
export type ThreadEntryQuery = z.infer<typeof ThreadEntryQuerySchema>;
