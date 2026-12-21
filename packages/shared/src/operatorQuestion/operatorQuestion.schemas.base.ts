// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';
import { OPERATOR_QUESTION_STATUS } from './operatorQuestion.constants.js';

export const OperatorQuestionSchemaBase = z.object({
  id: z.number().int(),
  session_id: z.number().int().nullable(),
  thread_id: z.number().int().nullable(),
  question: z.string(),
  options: z.unknown(),
  recommended: z.string().max(64).nullable(),
  blocking: z.boolean().default(false),
  status: z.enum(OPERATOR_QUESTION_STATUS),
  answer: z.string().nullable(),
  answeredAt: z.coerce.date().nullable(),
  outcome: z.string().nullable(),
  // -- generated fields (regen re-derives from the table) --
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  createdBy: z.number().int(),
  updatedBy: z.number().int(),
});

// Public shape — safe and minimal by design. Allowlist only.
export const OperatorQuestionPublicSchemaBase = OperatorQuestionSchemaBase.pick({
  id: true,
});

export const OperatorQuestionCreateSchemaBase = OperatorQuestionSchemaBase.omit({
  id: true, createdAt: true, updatedAt: true, createdBy: true, updatedBy: true,
});

// Safe to `.partial()` here and nowhere downstream: this derives from the
// MACHINE-OWNED base, which never carries a refinement. zod 4 throws on
// `.partial()` over a refined object, which is why consumers use this
// schema instead of re-deriving one from the owned CreateSchema.
export const OperatorQuestionUpdateSchemaBase = OperatorQuestionCreateSchemaBase.partial();

export const OperatorQuestionQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
