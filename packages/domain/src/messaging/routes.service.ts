import { createSystemActor } from '@hodor/core';
import type { MessageRouteKind } from '@app/shared/messageRoute/messageRoute.constants.js';
import { authService } from '../auth/auth.service.js';
import { messageRouteService } from '../messageRoute/messageRoute.service.js';
import { settingService } from '../setting/setting.service.js';
import { type Delivery, deliveryFor, type RouteRule, ruleFor, STARTING_ROUTES } from './routes.js';

// The routing rules in force, read from the operator's records. The starting
// rules are made once each, the first time a rule is looked for: after that
// they are the operator's to change, retire or delete, and one that was taken
// away is not made again (which were seeded is kept as an app-wide setting).

const SEEDED_KEY = 'messageRoutes.seeded';
const keyOf = (rule: Pick<RouteRule, 'kind' | 'topic'>) => `${rule.kind}:${rule.topic ?? '*'}`;

let started: Promise<void> | null = null;
function ensureStarting(): Promise<void> {
  started ??= (async () => {
    const actor = createSystemActor((await authService.seedSystem()).user_id);
    const kept = (await settingService.forUser())[SEEDED_KEY];
    const seeded = Array.isArray(kept)
      ? kept.filter((k): k is string => typeof k === 'string')
      : [];
    const wanted = STARTING_ROUTES.filter((rule) => !seeded.includes(keyOf(rule)));
    if (wanted.length === 0) return;
    for (const rule of wanted)
      await messageRouteService.create({ ...rule, status: 'active' }, actor);
    await settingService.setApp(SEEDED_KEY, [...seeded, ...wanted.map(keyOf)], actor);
  })();
  started.catch(() => {
    started = null;
  });
  return started;
}

export const routesService = {
  /** The rule for a message of this kind and topic. */
  async ruleFor(kind: MessageRouteKind, topic: string | null = null): Promise<RouteRule> {
    await ensureStarting().catch(() => undefined);
    const rows = await messageRouteService.findActive().catch(() => []);
    return ruleFor(rows, kind, topic);
  },

  /** How a message reaches a session, by its rule and what the session is doing. */
  async deliveryFor(
    kind: MessageRouteKind,
    topic: string | null,
    facts: { working: boolean; asked: boolean },
  ): Promise<Delivery> {
    return deliveryFor(await this.ruleFor(kind, topic), facts);
  },
};
