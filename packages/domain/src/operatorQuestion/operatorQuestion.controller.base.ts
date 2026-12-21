// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import type { Actor } from '@hodor/core';
import { operatorQuestionService as service } from './operatorQuestion.service.js';
import type { OperatorQuestionCreate, OperatorQuestionUpdate, OperatorQuestionQuery } from '@app/shared/operatorQuestion/operatorQuestion.schemas.js';

export const operatorQuestionControllerBase = {
  findById: (id: number) => service.findById(id),
  findOne: (where: Parameters<typeof service.findOne>[0]) => service.findOne(where),
  findMany: (query: OperatorQuestionQuery) => service.findMany(query),
  count: () => service.count(),
  exists: (where: Parameters<typeof service.exists>[0]) => service.exists(where),
  create: (data: OperatorQuestionCreate, actor: Actor) => service.create(data, actor),
  update: (id: number, patch: OperatorQuestionUpdate, actor: Actor) => service.update(id, patch, actor),
  remove: (id: number, actor: Actor) => service.remove(id, actor),
};
