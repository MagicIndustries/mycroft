// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';

export const RoleSchemaBase = z.object({
  id: z.number().int(),
  name: z.string(),
  /** The granted capability keys ('post:read', ...; '*' marks a superuser role). */
  capabilities: z.array(z.string()),
});

// A grantable key: '<module>:<action>'. The wildcard '*' is deliberately
// NOT grantable through the API — superuser roles come from seeding only.
export const CapabilityKeySchemaBase = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9-]+:[a-z0-9-]+$/);

export const RoleWriteSchemaBase = z.object({
  name: z.string().min(1).max(100),
  capabilities: z.array(CapabilityKeySchemaBase).default([]),
});

/** One declared group — mirrors core's CapabilityGroup for the role form. */
export const CapabilityGroupSchemaBase = z.object({
  id: z.string(),
  title: z.string(),
  actions: z.record(z.string(), z.string()),
});

export const RoleQuerySchemaBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  sortBy: z.enum(['id', 'name', 'createdAt', 'updatedAt']).default('id'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  /** Server-side search over the model's text fields. */
  q: z.string().max(200).optional(),
});
