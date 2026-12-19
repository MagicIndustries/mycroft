import type { Actor } from '@hodor/core';
import type { WorkLimitCreate, WorkLimitUpdate } from '@app/shared/workLimit/workLimit.schemas.js';
import { workLimitRepository as repo } from './workLimit.repository.js';
import { workLimitServiceBase as base } from './workLimit.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

// Told whenever a limit is made, changed or removed: work that waited on the
// old figure may now have room.
const changedHandlers: (() => void)[] = [];
const changed = () => {
  for (const told of changedHandlers) told();
};

export const workLimitService = {
  ...base,
  // -- custom domain methods below --
  findAll: () => repo.findAll(),
  everSeeded: () => repo.everSeeded(),
  onChanged(told: () => void): void {
    changedHandlers.push(told);
  },
  async create(data: WorkLimitCreate, actor: Actor) {
    const row = await base.create(data, actor);
    changed();
    return row;
  },
  async update(id: number, patch: WorkLimitUpdate, actor: Actor) {
    const row = await base.update(id, patch, actor);
    changed();
    return row;
  },
  async remove(id: number, actor: Actor) {
    const removed = await base.remove(id, actor);
    changed();
    return removed;
  },
};
