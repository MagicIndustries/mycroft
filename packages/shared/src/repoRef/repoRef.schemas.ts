import type { z } from 'zod';
import {
  RepoRefSchemaBase,
  RepoRefPublicSchemaBase,
  RepoRefCreateSchemaBase,
  RepoRefUpdateSchemaBase,
  RepoRefQuerySchemaBase,
} from './repoRef.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. RepoRefSchemaBase.extend({...})).

export const RepoRefSchema = RepoRefSchemaBase;
export type RepoRef = z.infer<typeof RepoRefSchema>;

export const RepoRefPublicSchema = RepoRefPublicSchemaBase;
export type RepoRefPublic = z.infer<typeof RepoRefPublicSchema>;

export const RepoRefCreateSchema = RepoRefCreateSchemaBase;
export type RepoRefCreate = z.infer<typeof RepoRefCreateSchema>;

export const RepoRefUpdateSchema = RepoRefUpdateSchemaBase;
export type RepoRefUpdate = z.infer<typeof RepoRefUpdateSchema>;

export const RepoRefQuerySchema = RepoRefQuerySchemaBase;
export type RepoRefQuery = z.infer<typeof RepoRefQuerySchema>;
