// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { settingRepository as repo } from './setting.repository.js';

const APP_SCOPE = 0;

export const settingServiceBase = {
  /** App defaults merged with the actor's overrides (user wins per key). */
  async forActor(actor: Actor | null): Promise<Record<string, unknown>> {
    return this.forUser(actor?.id);
  },

  /** Same merge by bare user id — for services acting on behalf of a user. */
  async forUser(userId?: number): Promise<Record<string, unknown>> {
    const rows = await repo.findForUser(userId);
    const merged: Record<string, unknown> = {};
    for (const row of rows.filter((r) => r.userId === APP_SCOPE)) merged[row.key] = row.value;
    for (const row of rows.filter((r) => r.userId !== APP_SCOPE)) merged[row.key] = row.value;
    return merged;
  },

  /** The actor's own preference. */
  async setUser(key: string, value: unknown, actor: Actor): Promise<void> {
    await repo.upsert(actor.id, key, value, actor);
  },

  /** An app-wide default — the router gates this on setting:admin. */
  async setApp(key: string, value: unknown, actor: Actor): Promise<void> {
    await repo.upsert(APP_SCOPE, key, value, actor);
  },
};
