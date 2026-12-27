// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  DeliverySchema, DeliveryCreateSchema, DeliveryUpdateSchema, DeliveryQuerySchema,
} from './delivery.schemas.js';

const c = initContract();

export const deliveryContractBase = c.router({
  list: {
    method: 'GET', path: '/deliveries',
    query: DeliveryQuerySchema,
    responses: { 200: listResponse(DeliverySchema) },
  },
  get: {
    method: 'GET', path: '/deliveries/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: DeliverySchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/deliveries',
    body: DeliveryCreateSchema,
    responses: { 201: DeliverySchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/deliveries/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: DeliveryUpdateSchema,
    responses: { 200: DeliverySchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/deliveries/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
