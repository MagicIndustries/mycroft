import type { z } from 'zod';
import {
  RepoSchemaBase,
  RepoPublicSchemaBase,
  RepoCreateSchemaBase,
  RepoUpdateSchemaBase,
  RepoQuerySchemaBase,
} from './repo.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. RepoSchemaBase.extend({...})).

export const RepoSchema = RepoSchemaBase;
export type Repo = z.infer<typeof RepoSchema>;

export const RepoPublicSchema = RepoPublicSchemaBase;
export type RepoPublic = z.infer<typeof RepoPublicSchema>;

export const RepoCreateSchema = RepoCreateSchemaBase;
export type RepoCreate = z.infer<typeof RepoCreateSchema>;

export const RepoUpdateSchema = RepoUpdateSchemaBase;
export type RepoUpdate = z.infer<typeof RepoUpdateSchema>;

export const RepoQuerySchema = RepoQuerySchemaBase;
export type RepoQuery = z.infer<typeof RepoQuerySchema>;
