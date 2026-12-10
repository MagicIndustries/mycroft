import type { Actor } from '@hodor/core';
import { parkedItemRepository as repo } from './parkedItem.repository.js';
import { parkedItemServiceBase as base } from './parkedItem.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).

export const parkedItemService = {
  ...base,
  // -- custom domain methods below --
  findOpen: () => repo.findOpen(),

  /** A session's turn ended: everything parked until then is now due. */
  async sessionWentIdle(sessionId: number, actor: Actor) {
    const waiting = (await repo.findOpen()).filter(
      (p) => p.session_id === sessionId && p.status === 'waiting' && p.trigger === 'session_idle',
    );
    for (const item of waiting)
      await base.update(item.id, { status: 'due', dueAt: new Date() }, actor);
  },
};
