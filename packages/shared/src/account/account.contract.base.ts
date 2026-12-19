// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  AccountSchema, AccountCreateSchema, AccountUpdateSchema, AccountQuerySchema,
} from './account.schemas.js';

const c = initContract();

export const accountContractBase = c.router({
  list: {
    method: 'GET', path: '/accounts',
    query: AccountQuerySchema,
    responses: { 200: listResponse(AccountSchema) },
  },
  get: {
    method: 'GET', path: '/accounts/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: AccountSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/accounts',
    body: AccountCreateSchema,
    responses: { 201: AccountSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/accounts/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: AccountUpdateSchema,
    responses: { 200: AccountSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/accounts/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
