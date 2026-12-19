import type { z } from 'zod';
import {
  QuotaReadingSchemaBase,
  QuotaReadingPublicSchemaBase,
  QuotaReadingCreateSchemaBase,
  QuotaReadingUpdateSchemaBase,
  QuotaReadingQuerySchemaBase,
} from './quotaReading.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. QuotaReadingSchemaBase.extend({...})).

export const QuotaReadingSchema = QuotaReadingSchemaBase;
export type QuotaReading = z.infer<typeof QuotaReadingSchema>;

export const QuotaReadingPublicSchema = QuotaReadingPublicSchemaBase;
export type QuotaReadingPublic = z.infer<typeof QuotaReadingPublicSchema>;

export const QuotaReadingCreateSchema = QuotaReadingCreateSchemaBase;
export type QuotaReadingCreate = z.infer<typeof QuotaReadingCreateSchema>;

export const QuotaReadingUpdateSchema = QuotaReadingUpdateSchemaBase;
export type QuotaReadingUpdate = z.infer<typeof QuotaReadingUpdateSchema>;

export const QuotaReadingQuerySchema = QuotaReadingQuerySchemaBase;
export type QuotaReadingQuery = z.infer<typeof QuotaReadingQuerySchema>;
