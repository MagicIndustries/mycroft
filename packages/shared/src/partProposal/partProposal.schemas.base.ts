// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { PART_PROPOSAL_KIND, PART_PROPOSAL_STATE } from './partProposal.constants.js';

export const PartProposalSchemaBase = z.object({
  id: z.number().int(),
  part_id: z.number().int().nullable(),
  name: z.string(),
  title: z.string(),
  kind: z.enum(PART_PROPOSAL_KIND),
  project_id: z.number().int().nullable(),
  summary: z.string().nullable(),
  body: z.string(),
  note: z.string(),
  fromSession_id: z.number().int().nullable(),
  state: z.enum(PART_PROPOSAL_STATE),
  answer: z.string().nullable(),
  decidedAt: z.coerce.date().nullable(),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const PartProposalPublicSchemaBase = PartProposalSchemaBase.pick({
  id: true,
});

export const PartProposalCreateSchemaBase = PartProposalSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const PartProposalUpdateSchemaBase = PartProposalCreateSchemaBase.partial();

export const PartProposalQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'name', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
