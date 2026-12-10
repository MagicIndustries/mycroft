import { defineRouter, requestContext, Forbidden, Unauthorized } from '@hodor/core';
import { settingCapabilities as caps } from '@app/shared/setting/setting.capabilities.js';
import { settingContract } from '@app/shared/setting/setting.contract.js';
import { settingController as controller } from '@app/domain/setting/setting.controller.js';

// The per-surface contract implementation: permission checks live HERE
// (per-API rules); workflows live in the domain controller.
// hodor sync wires this file into routers.gen.ts automatically.

export const settingRouter = defineRouter(settingContract, {
  // Anonymous callers get app defaults only — no gate by design.
  list: async ({ request }) => ({
    status: 200,
    body: await controller.list(requestContext(request).actor),
  }),
  setMine: async ({ params, body, request }) => {
    const { actor } = requestContext(request);
    if (!actor) throw new Unauthorized();
    await controller.setMine(params.key, body.value, actor);
    return { status: 204, body: undefined };
  },
  setApp: async ({ params, body, request }) => {
    const { actor } = requestContext(request);
    if (!actor?.can(caps.admin)) throw new Forbidden();
    await controller.setApp(params.key, body.value, actor);
    return { status: 204, body: undefined };
  },
});
