// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  AccessRequestSchema, AccessRequestCreateSchema, AccessRequestUpdateSchema, AccessRequestQuerySchema,
} from './accessRequest.schemas.js';

const c = initContract();

export const accessRequestContractBase = c.router({
  list: {
    method: 'GET', path: '/accessRequests',
    query: AccessRequestQuerySchema,
    responses: { 200: listResponse(AccessRequestSchema) },
  },
  get: {
    method: 'GET', path: '/accessRequests/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: AccessRequestSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/accessRequests',
    body: AccessRequestCreateSchema,
    responses: { 201: AccessRequestSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/accessRequests/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: AccessRequestUpdateSchema,
    responses: { 200: AccessRequestSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/accessRequests/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
