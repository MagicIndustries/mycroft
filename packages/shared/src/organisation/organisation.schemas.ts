import type { z } from 'zod';
import {
  OrganisationSchemaBase,
  OrganisationPublicSchemaBase,
  OrganisationCreateSchemaBase,
  OrganisationUpdateSchemaBase,
  OrganisationQuerySchemaBase,
} from './organisation.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. OrganisationSchemaBase.extend({...})).

export const OrganisationSchema = OrganisationSchemaBase;
export type Organisation = z.infer<typeof OrganisationSchema>;

export const OrganisationPublicSchema = OrganisationPublicSchemaBase;
export type OrganisationPublic = z.infer<typeof OrganisationPublicSchema>;

export const OrganisationCreateSchema = OrganisationCreateSchemaBase;
export type OrganisationCreate = z.infer<typeof OrganisationCreateSchema>;

export const OrganisationUpdateSchema = OrganisationUpdateSchemaBase;
export type OrganisationUpdate = z.infer<typeof OrganisationUpdateSchema>;

export const OrganisationQuerySchema = OrganisationQuerySchemaBase;
export type OrganisationQuery = z.infer<typeof OrganisationQuerySchema>;
