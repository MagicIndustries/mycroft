// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  SessionInstructionSchema, SessionInstructionCreateSchema, SessionInstructionUpdateSchema, SessionInstructionQuerySchema,
} from './sessionInstruction.schemas.js';

const c = initContract();

export const sessionInstructionContractBase = c.router({
  list: {
    method: 'GET', path: '/sessionInstructions',
    query: SessionInstructionQuerySchema,
    responses: { 200: listResponse(SessionInstructionSchema) },
  },
  get: {
    method: 'GET', path: '/sessionInstructions/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: SessionInstructionSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/sessionInstructions',
    body: SessionInstructionCreateSchema,
    responses: { 201: SessionInstructionSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/sessionInstructions/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: SessionInstructionUpdateSchema,
    responses: { 200: SessionInstructionSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/sessionInstructions/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
