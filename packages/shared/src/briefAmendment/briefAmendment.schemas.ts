import type { z } from 'zod';
import {
  BriefAmendmentSchemaBase,
  BriefAmendmentPublicSchemaBase,
  BriefAmendmentCreateSchemaBase,
  BriefAmendmentUpdateSchemaBase,
  BriefAmendmentQuerySchemaBase,
} from './briefAmendment.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. BriefAmendmentSchemaBase.extend({...})).

export const BriefAmendmentSchema = BriefAmendmentSchemaBase;
export type BriefAmendment = z.infer<typeof BriefAmendmentSchema>;

export const BriefAmendmentPublicSchema = BriefAmendmentPublicSchemaBase;
export type BriefAmendmentPublic = z.infer<typeof BriefAmendmentPublicSchema>;

export const BriefAmendmentCreateSchema = BriefAmendmentCreateSchemaBase;
export type BriefAmendmentCreate = z.infer<typeof BriefAmendmentCreateSchema>;

export const BriefAmendmentUpdateSchema = BriefAmendmentUpdateSchemaBase;
export type BriefAmendmentUpdate = z.infer<typeof BriefAmendmentUpdateSchema>;

export const BriefAmendmentQuerySchema = BriefAmendmentQuerySchemaBase;
export type BriefAmendmentQuery = z.infer<typeof BriefAmendmentQuerySchema>;
