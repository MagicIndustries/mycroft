import type { Actor } from '@hodor/core';
import { events } from '#events';
import type {
  AgentSessionCreate,
  AgentSessionUpdate,
} from '@app/shared/agentSession/agentSession.schemas.js';
import { agentSessionRepository as repo } from './agentSession.repository.js';
import { agentSessionServiceBase as base } from './agentSession.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const agentSessionService = {
  ...base,
  // -- custom domain methods below --

  /** Tell open control surfaces that something about this session changed. */
  announce: (id: number) => events.emit('agentSession.changed', { id }),

  // Every change to a session is announced, so a screen on another device is
  // never looking at stale state.
  async create(data: AgentSessionCreate, actor: Actor) {
    const row = await base.create(data, actor);
    await events.emit('agentSession.changed', { id: row.id });
    return row;
  },
  async update(id: number, patch: AgentSessionUpdate, actor: Actor) {
    const row = await base.update(id, patch, actor);
    await events.emit('agentSession.changed', { id });
    return row;
  },

  findLive: () => repo.findLive(),

  /** Resolve what a sender typed — an external id, an id prefix, or a title — to a live session. */
  async resolveLive(ref: string) {
    const live = await repo.findLive();
    return (
      live.find((s) => s.externalId === ref) ??
      live.find((s) => s.title === ref) ??
      live.find((s) => ref.length >= 8 && s.externalId.startsWith(ref))
    );
  },
};
