// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  ParkedItemSchema, ParkedItemCreateSchema, ParkedItemUpdateSchema, ParkedItemQuerySchema,
} from './parkedItem.schemas.js';

const c = initContract();

export const parkedItemContractBase = c.router({
  list: {
    method: 'GET', path: '/parkedItems',
    query: ParkedItemQuerySchema,
    responses: { 200: listResponse(ParkedItemSchema) },
  },
  get: {
    method: 'GET', path: '/parkedItems/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: ParkedItemSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/parkedItems',
    body: ParkedItemCreateSchema,
    responses: { 201: ParkedItemSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/parkedItems/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: ParkedItemUpdateSchema,
    responses: { 200: ParkedItemSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/parkedItems/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
