// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  QuotaReadingSchema, QuotaReadingCreateSchema, QuotaReadingUpdateSchema, QuotaReadingQuerySchema,
} from './quotaReading.schemas.js';

const c = initContract();

export const quotaReadingContractBase = c.router({
  list: {
    method: 'GET', path: '/quotaReadings',
    query: QuotaReadingQuerySchema,
    responses: { 200: listResponse(QuotaReadingSchema) },
  },
  get: {
    method: 'GET', path: '/quotaReadings/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: QuotaReadingSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/quotaReadings',
    body: QuotaReadingCreateSchema,
    responses: { 201: QuotaReadingSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/quotaReadings/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: QuotaReadingUpdateSchema,
    responses: { 200: QuotaReadingSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/quotaReadings/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
