import type { z } from 'zod';
import {
  PartProposalSchemaBase,
  PartProposalPublicSchemaBase,
  PartProposalCreateSchemaBase,
  PartProposalUpdateSchemaBase,
  PartProposalQuerySchemaBase,
} from './partProposal.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. PartProposalSchemaBase.extend({...})).

export const PartProposalSchema = PartProposalSchemaBase;
export type PartProposal = z.infer<typeof PartProposalSchema>;

export const PartProposalPublicSchema = PartProposalPublicSchemaBase;
export type PartProposalPublic = z.infer<typeof PartProposalPublicSchema>;

export const PartProposalCreateSchema = PartProposalCreateSchemaBase;
export type PartProposalCreate = z.infer<typeof PartProposalCreateSchema>;

export const PartProposalUpdateSchema = PartProposalUpdateSchemaBase;
export type PartProposalUpdate = z.infer<typeof PartProposalUpdateSchema>;

export const PartProposalQuerySchema = PartProposalQuerySchemaBase;
export type PartProposalQuery = z.infer<typeof PartProposalQuerySchema>;
