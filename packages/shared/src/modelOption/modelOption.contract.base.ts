// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  ModelOptionSchema, ModelOptionCreateSchema, ModelOptionUpdateSchema, ModelOptionQuerySchema,
} from './modelOption.schemas.js';

const c = initContract();

export const modelOptionContractBase = c.router({
  list: {
    method: 'GET', path: '/modelOptions',
    query: ModelOptionQuerySchema,
    responses: { 200: listResponse(ModelOptionSchema) },
  },
  get: {
    method: 'GET', path: '/modelOptions/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: ModelOptionSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/modelOptions',
    body: ModelOptionCreateSchema,
    responses: { 201: ModelOptionSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/modelOptions/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: ModelOptionUpdateSchema,
    responses: { 200: ModelOptionSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/modelOptions/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
