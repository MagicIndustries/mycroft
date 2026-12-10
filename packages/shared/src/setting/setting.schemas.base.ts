// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';

// A JSON value of any shape; consumers narrow per key.
export const SettingValueSchemaBase = z.unknown();

export const SettingsMapSchemaBase = z.object({
  settings: z.record(z.string(), SettingValueSchemaBase),
});

export const SettingWriteSchemaBase = z.object({
  value: SettingValueSchemaBase,
});

export const SettingKeySchemaBase = z.object({
  // 'app' is reserved by the route grammar (/settings/app/:key).
  key: z
    .string()
    .min(1)
    .max(100)
    .refine((key) => key !== 'app', { message: "the key 'app' is reserved" }),
});
