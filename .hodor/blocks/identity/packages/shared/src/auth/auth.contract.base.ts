// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { errorBody } from '@hodor/core/contract';
import {
  LoginRequestSchema,
  LoginResponseSchema,
  ForgotRequestSchema,
  ResetRequestSchema,
  MeSchema,
} from './auth.schemas.js';

const c = initContract();

export const authContractBase = c.router({
  login: {
    method: 'POST',
    path: '/auth/login',
    body: LoginRequestSchema,
    responses: { 200: LoginResponseSchema, 401: errorBody, 429: errorBody },
  },
  me: {
    // Who am I, and what can I do — the client's UI-gating source
    // (useCan / <Guarded>). Enforcement stays server-side.
    method: 'GET',
    path: '/auth/me',
    responses: { 200: MeSchema, 403: errorBody },
  },
  logout: {
    // The session to end comes from the Authorization header, not the body.
    method: 'POST',
    path: '/auth/logout',
    body: c.noBody(),
    responses: { 204: c.noBody() },
  },
  forgot: {
    // Always 204 — the API never confirms whether an email exists.
    method: 'POST',
    path: '/auth/forgot',
    body: ForgotRequestSchema,
    responses: { 204: c.noBody(), 429: errorBody },
  },
  reset: {
    method: 'POST',
    path: '/auth/reset',
    body: ResetRequestSchema,
    responses: { 204: c.noBody(), 401: errorBody },
  },
  // Cross-surface SSO handoff (OAuth authorization-code shape): the source
  // SPA mints a short-lived single-use code, carries it across in the URL
  // fragment, and the target SPA redeems it for its own session. Inline
  // schemas: the shapes are protocol-fixed, not app-extensible.
  ssoCode: {
    // Authed — the code is minted for the caller's own identity.
    method: 'POST',
    path: '/auth/sso/code',
    body: c.noBody(),
    responses: { 200: z.object({ code: z.string() }), 401: errorBody },
  },
  ssoRedeem: {
    // Anonymous — the code IS the credential. Single-use, 60s expiry.
    method: 'POST',
    path: '/auth/sso/redeem',
    body: z.object({ code: z.string().min(1).max(128) }),
    responses: { 200: z.object({ token: z.string() }), 401: errorBody },
  },
});
