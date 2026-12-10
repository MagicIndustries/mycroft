// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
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
    return row;
  },
  async update(id: number, patch: AgentSessionUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    return removed;
  },
};
