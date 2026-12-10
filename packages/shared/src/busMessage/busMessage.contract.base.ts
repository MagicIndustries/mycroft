// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  BusMessageSchema, BusMessageCreateSchema, BusMessageUpdateSchema, BusMessageQuerySchema,
} from './busMessage.schemas.js';

const c = initContract();

export const busMessageContractBase = c.router({
  list: {
    method: 'GET', path: '/busMessages',
    query: BusMessageQuerySchema,
    responses: { 200: listResponse(BusMessageSchema) },
  },
  get: {
    method: 'GET', path: '/busMessages/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: BusMessageSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/busMessages',
    body: BusMessageCreateSchema,
    responses: { 201: BusMessageSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/busMessages/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: BusMessageUpdateSchema,
    responses: { 200: BusMessageSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/busMessages/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
