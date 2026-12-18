import type { z } from 'zod';
import {
  ProjectRepoSchemaBase,
  ProjectRepoPublicSchemaBase,
  ProjectRepoCreateSchemaBase,
  ProjectRepoUpdateSchemaBase,
  ProjectRepoQuerySchemaBase,
} from './projectRepo.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. ProjectRepoSchemaBase.extend({...})).

export const ProjectRepoSchema = ProjectRepoSchemaBase;
export type ProjectRepo = z.infer<typeof ProjectRepoSchema>;

export const ProjectRepoPublicSchema = ProjectRepoPublicSchemaBase;
export type ProjectRepoPublic = z.infer<typeof ProjectRepoPublicSchema>;

export const ProjectRepoCreateSchema = ProjectRepoCreateSchemaBase;
export type ProjectRepoCreate = z.infer<typeof ProjectRepoCreateSchema>;

export const ProjectRepoUpdateSchema = ProjectRepoUpdateSchemaBase;
export type ProjectRepoUpdate = z.infer<typeof ProjectRepoUpdateSchema>;

export const ProjectRepoQuerySchema = ProjectRepoQuerySchemaBase;
export type ProjectRepoQuery = z.infer<typeof ProjectRepoQuerySchema>;
