import type { z } from 'zod';
import {
  ThreadEntrySchemaBase,
  ThreadEntryPublicSchemaBase,
  ThreadEntryCreateSchemaBase,
  ThreadEntryQuerySchemaBase,
} from './threadEntry.schemas.base.js';
import { updateOf } from '../updateOf.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. ThreadEntrySchemaBase.extend({...})).

export const ThreadEntrySchema = ThreadEntrySchemaBase;
export type ThreadEntry = z.infer<typeof ThreadEntrySchema>;

export const ThreadEntryPublicSchema = ThreadEntryPublicSchemaBase;
export type ThreadEntryPublic = z.infer<typeof ThreadEntryPublicSchema>;

export const ThreadEntryCreateSchema = ThreadEntryCreateSchemaBase;
export type ThreadEntryCreate = z.infer<typeof ThreadEntryCreateSchema>;

// Not the generated base: that one writes defaults over fields a PATCH left out.
export const ThreadEntryUpdateSchema = updateOf(ThreadEntryCreateSchemaBase);
export type ThreadEntryUpdate = z.infer<typeof ThreadEntryUpdateSchema>;

export const ThreadEntryQuerySchema = ThreadEntryQuerySchemaBase;
export type ThreadEntryQuery = z.infer<typeof ThreadEntryQuerySchema>;
