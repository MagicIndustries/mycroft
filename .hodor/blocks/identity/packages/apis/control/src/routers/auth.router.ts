import { defineRouter, requestContext, Unauthorized } from '@hodor/core';
import { authContract } from '@app/shared/auth/auth.contract.js';
import { bearerToken } from '@app/domain/auth/auth.actor.js';
import { authController as controller } from '@app/domain/auth/auth.controller.js';

// The auth surface is anonymous by design — no permission checks here
// (me is the one exception: it needs a session, not a capability).
// hodor sync wires this file into routers.gen.ts automatically.

export const authRouter = defineRouter(authContract, {
  login: async ({ body }) => ({
    status: 200,
    body: await controller.login(body),
  }),
  me: async ({ request }) => {
    const { actor } = requestContext(request);
    if (!actor) throw new Unauthorized();
    return { status: 200, body: await controller.me(actor.id) };
  },
  logout: async ({ request }) => {
    await controller.logout(bearerToken(request));
    return { status: 204, body: undefined };
  },
  forgot: async ({ body }) => {
    await controller.forgot(body);
    return { status: 204, body: undefined };
  },
  reset: async ({ body }) => {
    await controller.reset(body);
    return { status: 204, body: undefined };
  },
  ssoCode: async ({ request }) => {
    const { actor } = requestContext(request);
    if (!actor) throw new Unauthorized();
    return { status: 200, body: await controller.createSsoCode(actor) };
  },
  ssoRedeem: async ({ body }) => ({
    status: 200,
    body: await controller.redeemSsoCode(body.code),
  }),
});
