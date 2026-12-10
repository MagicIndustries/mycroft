import type { z } from 'zod';
import {
  LoginRequestSchemaBase,
  LoginResponseSchemaBase,
  ForgotRequestSchemaBase,
  ResetRequestSchemaBase,
  MeSchemaBase,
} from './auth.schemas.base.js';

// Owned forever — hodor never touches this file. Every import site uses these
// names, so overriding here wins everywhere.

export const LoginRequestSchema = LoginRequestSchemaBase;
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const LoginResponseSchema = LoginResponseSchemaBase;
export type LoginResponse = z.infer<typeof LoginResponseSchema>;

export const ForgotRequestSchema = ForgotRequestSchemaBase;
export type ForgotRequest = z.infer<typeof ForgotRequestSchema>;

export const ResetRequestSchema = ResetRequestSchemaBase;
export type ResetRequest = z.infer<typeof ResetRequestSchema>;

export const MeSchema = MeSchemaBase;
export type Me = z.infer<typeof MeSchema>;
