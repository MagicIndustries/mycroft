import type { z } from 'zod';
import {
  ApprovalSchemaBase,
  ApprovalPublicSchemaBase,
  ApprovalCreateSchemaBase,
  ApprovalUpdateSchemaBase,
  ApprovalQuerySchemaBase,
} from './approval.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. ApprovalSchemaBase.extend({...})).

export const ApprovalSchema = ApprovalSchemaBase;
export type Approval = z.infer<typeof ApprovalSchema>;

export const ApprovalPublicSchema = ApprovalPublicSchemaBase;
export type ApprovalPublic = z.infer<typeof ApprovalPublicSchema>;

export const ApprovalCreateSchema = ApprovalCreateSchemaBase;
export type ApprovalCreate = z.infer<typeof ApprovalCreateSchema>;

export const ApprovalUpdateSchema = ApprovalUpdateSchemaBase;
export type ApprovalUpdate = z.infer<typeof ApprovalUpdateSchema>;

export const ApprovalQuerySchema = ApprovalQuerySchemaBase;
export type ApprovalQuery = z.infer<typeof ApprovalQuerySchema>;
