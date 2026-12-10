// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { agentSessionRepository as repo } from './agentSession.repository.js';
import type { AgentSessionCreate, AgentSessionUpdate, AgentSessionQuery } from '@app/shared/agentSession/agentSession.schemas.js';

export const agentSessionServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: AgentSessionQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: AgentSessionCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('agentSession.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: AgentSessionUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('agentSession.removed', { id, actor: actor.id });
    return removed;
  },
};
