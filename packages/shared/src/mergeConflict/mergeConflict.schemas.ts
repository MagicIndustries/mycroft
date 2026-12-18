import type { z } from 'zod';
import {
  MergeConflictSchemaBase,
  MergeConflictPublicSchemaBase,
  MergeConflictCreateSchemaBase,
  MergeConflictUpdateSchemaBase,
  MergeConflictQuerySchemaBase,
} from './mergeConflict.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. MergeConflictSchemaBase.extend({...})).

export const MergeConflictSchema = MergeConflictSchemaBase;
export type MergeConflict = z.infer<typeof MergeConflictSchema>;

export const MergeConflictPublicSchema = MergeConflictPublicSchemaBase;
export type MergeConflictPublic = z.infer<typeof MergeConflictPublicSchema>;

export const MergeConflictCreateSchema = MergeConflictCreateSchemaBase;
export type MergeConflictCreate = z.infer<typeof MergeConflictCreateSchema>;

export const MergeConflictUpdateSchema = MergeConflictUpdateSchemaBase;
export type MergeConflictUpdate = z.infer<typeof MergeConflictUpdateSchema>;

export const MergeConflictQuerySchema = MergeConflictQuerySchemaBase;
export type MergeConflictQuery = z.infer<typeof MergeConflictQuerySchema>;
