// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  WorkLimitSchema, WorkLimitCreateSchema, WorkLimitUpdateSchema, WorkLimitQuerySchema,
} from './workLimit.schemas.js';

const c = initContract();

export const workLimitContractBase = c.router({
  list: {
    method: 'GET', path: '/workLimits',
    query: WorkLimitQuerySchema,
    responses: { 200: listResponse(WorkLimitSchema) },
  },
  get: {
    method: 'GET', path: '/workLimits/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: WorkLimitSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/workLimits',
    body: WorkLimitCreateSchema,
    responses: { 201: WorkLimitSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/workLimits/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: WorkLimitUpdateSchema,
    responses: { 200: WorkLimitSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/workLimits/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
