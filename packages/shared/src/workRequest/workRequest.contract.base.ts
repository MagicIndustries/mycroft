// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  WorkRequestSchema, WorkRequestCreateSchema, WorkRequestUpdateSchema, WorkRequestQuerySchema,
} from './workRequest.schemas.js';

const c = initContract();

export const workRequestContractBase = c.router({
  list: {
    method: 'GET', path: '/workRequests',
    query: WorkRequestQuerySchema,
    responses: { 200: listResponse(WorkRequestSchema) },
  },
  get: {
    method: 'GET', path: '/workRequests/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: WorkRequestSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/workRequests',
    body: WorkRequestCreateSchema,
    responses: { 201: WorkRequestSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/workRequests/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: WorkRequestUpdateSchema,
    responses: { 200: WorkRequestSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/workRequests/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
