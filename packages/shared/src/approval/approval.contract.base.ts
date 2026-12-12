// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  ApprovalSchema, ApprovalCreateSchema, ApprovalUpdateSchema, ApprovalQuerySchema,
} from './approval.schemas.js';

const c = initContract();

export const approvalContractBase = c.router({
  list: {
    method: 'GET', path: '/approvals',
    query: ApprovalQuerySchema,
    responses: { 200: listResponse(ApprovalSchema) },
  },
  get: {
    method: 'GET', path: '/approvals/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: ApprovalSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/approvals',
    body: ApprovalCreateSchema,
    responses: { 201: ApprovalSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/approvals/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: ApprovalUpdateSchema,
    responses: { 200: ApprovalSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/approvals/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
