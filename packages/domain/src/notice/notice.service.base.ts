// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { events } from '#events';
import { noticeRepository as repo } from './notice.repository.js';
import type { NoticeCreate, NoticeUpdate, NoticeQuery } from '@app/shared/notice/notice.schemas.js';

export const noticeServiceBase = {
  findById: (id: number) => repo.findById(id),
  findOne: (where: Parameters<typeof repo.findOne>[0]) => repo.findOne(where),
  findMany: (query: NoticeQuery) => repo.findMany(query),
  count: () => repo.count(),
  exists: (where: Parameters<typeof repo.exists>[0]) => repo.exists(where),

  async create(data: NoticeCreate, actor: Actor) {
    const row = await repo.create(data, actor);
    await events.emit('notice.created', { id: row.id, actor: actor.id });
    return row;
  },
  async update(id: number, patch: NoticeUpdate, actor: Actor) {
    return repo.update(id, patch, actor);
  },
  async remove(id: number, actor: Actor) {
    const removed = await repo.remove(id, actor);
    if (removed) await events.emit('notice.removed', { id, actor: actor.id });
    return removed;
  },
};
