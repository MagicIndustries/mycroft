import type { Actor } from '@hodor/core';
import type {
  SecretDescribe,
  SecretQuery,
  SecretStore,
} from '@app/shared/secret/secret.schemas.js';
import { secretControllerBase as base } from './secret.controller.base.js';
import { secretService as service, summaryOf } from './secret.service.js';

// The orchestration tier (owned forever): workflows composing services live
// here — routers, consumers, jobs and CLIs all call the controller. Override
// base methods by redefining them (base.method() delegates).

export const secretController = {
  ...base,
  // -- custom workflows below --
  // Everything a surface is given goes through summaryOf, so a secret's
  // reference never reaches a router.
  async summaries(query: SecretQuery) {
    const { items, total } = await service.findMany(query);
    return { items: items.map(summaryOf), total };
  },
  async summary(id: number) {
    const row = await service.findById(id);
    return row ? summaryOf(row) : undefined;
  },
  async store(input: SecretStore, actor: Actor) {
    const row = await service.store(input, actor);
    return 'error' in row ? row : summaryOf(row);
  },
  async describe(id: number, patch: SecretDescribe, actor: Actor) {
    const row = await service.describe(id, patch, actor);
    return !row || 'error' in row ? row : summaryOf(row);
  },
  async rotate(id: number, value: string, actor: Actor) {
    const row = await service.rotate(id, value, actor);
    return !row || 'error' in row ? row : summaryOf(row);
  },
  async retire(id: number, actor: Actor) {
    const row = await service.retire(id, actor);
    return row ? summaryOf(row) : undefined;
  },
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
