// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  ThreadWorktreeSchema, ThreadWorktreeCreateSchema, ThreadWorktreeUpdateSchema, ThreadWorktreeQuerySchema,
} from './threadWorktree.schemas.js';

const c = initContract();

export const threadWorktreeContractBase = c.router({
  list: {
    method: 'GET', path: '/threadWorktrees',
    query: ThreadWorktreeQuerySchema,
    responses: { 200: listResponse(ThreadWorktreeSchema) },
  },
  get: {
    method: 'GET', path: '/threadWorktrees/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: ThreadWorktreeSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/threadWorktrees',
    body: ThreadWorktreeCreateSchema,
    responses: { 201: ThreadWorktreeSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/threadWorktrees/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: ThreadWorktreeUpdateSchema,
    responses: { 200: ThreadWorktreeSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/threadWorktrees/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
