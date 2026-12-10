// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { z } from 'zod';

export const LoginRequestSchemaBase = z.object({
  email: z.email(),
  password: z.string().min(1).max(128),
});

export const LoginResponseSchemaBase = z.object({
  token: z.string(),
  user_id: z.number().int(),
});

export const ForgotRequestSchemaBase = z.object({
  email: z.email(),
});

export const ResetRequestSchemaBase = z.object({
  token: z.string().length(64),
  password: z.string().min(12).max(128),
});

/** The signed-in actor as the client sees it — drives useCan/<Guarded>. */
export const MeSchemaBase = z.object({
  id: z.number().int(),
  email: z.email(),
  /** Granted capability keys (the wildcard is expressed via `all`, not listed). */
  capabilities: z.array(z.string()),
  /** True for superusers ('*' holders) — every capability check passes. */
  all: z.boolean(),
});
