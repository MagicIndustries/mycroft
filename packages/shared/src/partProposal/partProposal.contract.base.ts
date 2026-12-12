// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  PartProposalSchema, PartProposalCreateSchema, PartProposalUpdateSchema, PartProposalQuerySchema,
} from './partProposal.schemas.js';

const c = initContract();

export const partProposalContractBase = c.router({
  list: {
    method: 'GET', path: '/partProposals',
    query: PartProposalQuerySchema,
    responses: { 200: listResponse(PartProposalSchema) },
  },
  get: {
    method: 'GET', path: '/partProposals/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: PartProposalSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/partProposals',
    body: PartProposalCreateSchema,
    responses: { 201: PartProposalSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/partProposals/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: PartProposalUpdateSchema,
    responses: { 200: PartProposalSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/partProposals/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
