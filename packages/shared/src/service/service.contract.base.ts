// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  ServiceSchema, ServiceCreateSchema, ServiceUpdateSchema, ServiceQuerySchema,
} from './service.schemas.js';

const c = initContract();

export const serviceContractBase = c.router({
  list: {
    method: 'GET', path: '/services',
    query: ServiceQuerySchema,
    responses: { 200: listResponse(ServiceSchema) },
  },
  get: {
    method: 'GET', path: '/services/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: ServiceSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/services',
    body: ServiceCreateSchema,
    responses: { 201: ServiceSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/services/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: ServiceUpdateSchema,
    responses: { 200: ServiceSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/services/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
