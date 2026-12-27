import { z } from 'zod';
import {
  DeliverySchemaBase,
  DeliveryPublicSchemaBase,
  DeliveryCreateSchemaBase,
  DeliveryUpdateSchemaBase,
  DeliveryQuerySchemaBase,
} from './delivery.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. DeliverySchemaBase.extend({...})).

// A delivery is the done gate's record for one branch of one thread: work is
// only delivered when it is pushed with a pull request open, its CI has
// passed, and an independent reviewer has checked it against what was asked
// and the operator's rules. Until then it is built, not delivered.

export const DeliveryCheckRunSchema = z.object({
  name: z.string(),
  state: z.enum(['passed', 'failed', 'pending', 'skipped']),
  url: z.string().optional(),
});

export const DeliveryReviewNotesSchema = z.object({
  summary: z.string(),
  findings: z.array(
    z.object({
      severity: z.enum(['blocker', 'concern', 'nit']),
      where: z.string().optional(),
      issue: z.string(),
    }),
  ),
  adjustments: z.array(z.object({ what: z.string(), why: z.string() })).optional(),
  unchecked: z.array(z.string()).optional(),
});

const own = {
  checkRuns: z.array(DeliveryCheckRunSchema).nullable(),
  reviewNotes: DeliveryReviewNotesSchema.nullable(),
  base: z.string().min(1).max(255),
  pushedAt: z.coerce.date().nullable(),
};

export const DeliverySchema = DeliverySchemaBase.extend(own);
export type Delivery = z.infer<typeof DeliverySchema>;

export const DeliveryPublicSchema = DeliveryPublicSchemaBase;
export type DeliveryPublic = z.infer<typeof DeliveryPublicSchema>;

export const DeliveryCreateSchema = DeliveryCreateSchemaBase.extend(own);
export type DeliveryCreate = z.infer<typeof DeliveryCreateSchema>;

export const DeliveryUpdateSchema = DeliveryUpdateSchemaBase.extend({
  checkRuns: own.checkRuns.optional(),
  reviewNotes: own.reviewNotes.optional(),
  base: own.base.optional(),
  pushedAt: own.pushedAt.optional(),
});
export type DeliveryUpdate = z.infer<typeof DeliveryUpdateSchema>;

export const DeliveryQuerySchema = DeliveryQuerySchemaBase;
export type DeliveryQuery = z.infer<typeof DeliveryQuerySchema>;
