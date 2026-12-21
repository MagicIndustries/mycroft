// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  NoticeSchema, NoticeCreateSchema, NoticeUpdateSchema, NoticeQuerySchema,
} from './notice.schemas.js';

const c = initContract();

export const noticeContractBase = c.router({
  list: {
    method: 'GET', path: '/notices',
    query: NoticeQuerySchema,
    responses: { 200: listResponse(NoticeSchema) },
  },
  get: {
    method: 'GET', path: '/notices/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: NoticeSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/notices',
    body: NoticeCreateSchema,
    responses: { 201: NoticeSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/notices/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: NoticeUpdateSchema,
    responses: { 200: NoticeSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/notices/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
