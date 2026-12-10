// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { Unauthorized } from '@hodor/core';
import { authService as service } from './auth.service.js';
import type { LoginRequest, ForgotRequest, ResetRequest } from '@app/shared/auth/auth.schemas.js';

export const authControllerBase = {
  async login(body: LoginRequest) {
    const result = await service.login(body.email, body.password);
    // One 401 for every failure mode — no user enumeration.
    if (!result) throw new Unauthorized();
    return result;
  },
  async me(actorId: number) {
    const result = await service.me(actorId);
    if (!result) throw new Unauthorized();
    return result;
  },
  async logout(token: string | null) {
    if (token) await service.logout(token);
  },
  async forgot(body: ForgotRequest) {
    // The token in the result is deliberately discarded: mail is the only channel.
    await service.requestPasswordReset(body.email);
  },
  async reset(body: ResetRequest) {
    await service.resetPassword(body.token, body.password);
  },
  async createSsoCode(actor: { id: number; can(permission: string): boolean }) {
    return service.createSsoCode(actor);
  },
  async redeemSsoCode(code: string) {
    const result = await service.redeemSsoCode(code);
    // One 401 for every failure mode — a probe learns nothing.
    if (!result) throw new Unauthorized();
    return { token: result.token };
  },
};
