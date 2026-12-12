import { z } from 'zod';
import {
  SecretSchemaBase,
  SecretPublicSchemaBase,
  SecretCreateSchemaBase,
  SecretUpdateSchemaBase,
  SecretQuerySchemaBase,
} from './secret.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere (e.g. SecretSchemaBase.extend({...})).

// The row as the database holds it. `ref` is the adapter's reference to the
// value (for the built-in adapter, the sealed value itself), so this shape is
// for the server only; nothing the API sends is built from it.
export const SecretSchema = SecretSchemaBase;
export type Secret = z.infer<typeof SecretSchema>;

export const SecretPublicSchema = SecretPublicSchemaBase;
export type SecretPublic = z.infer<typeof SecretPublicSchema>;

export const SecretCreateSchema = SecretCreateSchemaBase;
export type SecretCreate = z.infer<typeof SecretCreateSchema>;

export const SecretUpdateSchema = SecretUpdateSchemaBase;
export type SecretUpdate = z.infer<typeof SecretUpdateSchema>;

export const SecretQuerySchema = SecretQuerySchemaBase;
export type SecretQuery = z.infer<typeof SecretQuerySchema>;

/** What the API says about a secret: everything except the value and its reference. */
export const SecretSummarySchema = SecretSchemaBase.omit({ ref: true });
export type SecretSummary = z.infer<typeof SecretSummarySchema>;

const described = SecretSchemaBase.pick({
  level: true,
  environment: true,
  organisation: true,
  project_id: true,
  description: true,
}).extend({
  name: z.string().trim().min(1, 'Give it a name'),
  service: z.string().trim().min(1, 'Say which service it is for'),
});

/** A new secret: its description and, once only, its value. */
export const SecretStoreSchema = described.extend({
  value: z.string().min(1, 'Enter the value'),
});
export type SecretStore = z.infer<typeof SecretStoreSchema>;

/** A change to what a secret is said to be. The value is changed by rotating it. */
export const SecretDescribeSchema = described.partial();
export type SecretDescribe = z.infer<typeof SecretDescribeSchema>;

export const SecretRotateSchema = z.object({ value: z.string().min(1, 'Enter the new value') });
export type SecretRotate = z.infer<typeof SecretRotateSchema>;
