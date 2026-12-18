import type { z } from 'zod';
import {
  RepoNeedSchemaBase,
  RepoNeedPublicSchemaBase,
  RepoNeedCreateSchemaBase,
  RepoNeedUpdateSchemaBase,
  RepoNeedQuerySchemaBase,
} from './repoNeed.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. RepoNeedSchemaBase.extend({...})).

export const RepoNeedSchema = RepoNeedSchemaBase;
export type RepoNeed = z.infer<typeof RepoNeedSchema>;

export const RepoNeedPublicSchema = RepoNeedPublicSchemaBase;
export type RepoNeedPublic = z.infer<typeof RepoNeedPublicSchema>;

export const RepoNeedCreateSchema = RepoNeedCreateSchemaBase;
export type RepoNeedCreate = z.infer<typeof RepoNeedCreateSchema>;

export const RepoNeedUpdateSchema = RepoNeedUpdateSchemaBase;
export type RepoNeedUpdate = z.infer<typeof RepoNeedUpdateSchema>;

export const RepoNeedQuerySchema = RepoNeedQuerySchemaBase;
export type RepoNeedQuery = z.infer<typeof RepoNeedQuerySchema>;
