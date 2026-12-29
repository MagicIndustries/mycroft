// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  WorkItemSchema, WorkItemCreateSchema, WorkItemUpdateSchema, WorkItemQuerySchema,
} from './workItem.schemas.js';

const c = initContract();

export const workItemContractBase = c.router({
  list: {
    method: 'GET', path: '/workItems',
    query: WorkItemQuerySchema,
    responses: { 200: listResponse(WorkItemSchema) },
  },
  get: {
    method: 'GET', path: '/workItems/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: WorkItemSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/workItems',
    body: WorkItemCreateSchema,
    responses: { 201: WorkItemSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/workItems/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: WorkItemUpdateSchema,
    responses: { 200: WorkItemSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/workItems/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
