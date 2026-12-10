// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { settingService as service } from './setting.service.js';

export const settingControllerBase = {
  /** Anonymous callers (null actor) get app defaults only. */
  async list(actor: Actor | null) {
    return { settings: await service.forActor(actor) };
  },
  setMine: (key: string, value: unknown, actor: Actor) => service.setUser(key, value, actor),
  setApp: (key: string, value: unknown, actor: Actor) => service.setApp(key, value, actor),
};
