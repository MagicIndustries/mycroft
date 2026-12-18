import type { z } from 'zod';
import {
  RepoNeedSchemaBase,
  RepoNeedPublicSchemaBase,
  RepoNeedCreateSchemaBase,
  RepoNeedQuerySchemaBase,
} from './repoNeed.schemas.base.js';
import { updateOf } from '../updateOf.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. RepoNeedSchemaBase.extend({...})).

export const RepoNeedSchema = RepoNeedSchemaBase;
export type RepoNeed = z.infer<typeof RepoNeedSchema>;

export const RepoNeedPublicSchema = RepoNeedPublicSchemaBase;
export type RepoNeedPublic = z.infer<typeof RepoNeedPublicSchema>;

export const RepoNeedCreateSchema = RepoNeedCreateSchemaBase;
export type RepoNeedCreate = z.infer<typeof RepoNeedCreateSchema>;

// Not the generated base: that one writes defaults over fields a PATCH left out.
export const RepoNeedUpdateSchema = updateOf(RepoNeedCreateSchemaBase);
export type RepoNeedUpdate = z.infer<typeof RepoNeedUpdateSchema>;

export const RepoNeedQuerySchema = RepoNeedQuerySchemaBase;
export type RepoNeedQuery = z.infer<typeof RepoNeedQuerySchema>;
