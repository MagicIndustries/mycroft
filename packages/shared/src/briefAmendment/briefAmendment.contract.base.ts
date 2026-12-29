// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  BriefAmendmentSchema, BriefAmendmentCreateSchema, BriefAmendmentUpdateSchema, BriefAmendmentQuerySchema,
} from './briefAmendment.schemas.js';

const c = initContract();

export const briefAmendmentContractBase = c.router({
  list: {
    method: 'GET', path: '/briefAmendments',
    query: BriefAmendmentQuerySchema,
    responses: { 200: listResponse(BriefAmendmentSchema) },
  },
  get: {
    method: 'GET', path: '/briefAmendments/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: BriefAmendmentSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/briefAmendments',
    body: BriefAmendmentCreateSchema,
    responses: { 201: BriefAmendmentSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/briefAmendments/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: BriefAmendmentUpdateSchema,
    responses: { 200: BriefAmendmentSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/briefAmendments/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
