// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  MergeConflictSchema, MergeConflictCreateSchema, MergeConflictUpdateSchema, MergeConflictQuerySchema,
} from './mergeConflict.schemas.js';

const c = initContract();

export const mergeConflictContractBase = c.router({
  list: {
    method: 'GET', path: '/mergeConflicts',
    query: MergeConflictQuerySchema,
    responses: { 200: listResponse(MergeConflictSchema) },
  },
  get: {
    method: 'GET', path: '/mergeConflicts/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: MergeConflictSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/mergeConflicts',
    body: MergeConflictCreateSchema,
    responses: { 201: MergeConflictSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/mergeConflicts/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: MergeConflictUpdateSchema,
    responses: { 200: MergeConflictSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/mergeConflicts/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
