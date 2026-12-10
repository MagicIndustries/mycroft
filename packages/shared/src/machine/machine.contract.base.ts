// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  MachineSchema, MachineCreateSchema, MachineUpdateSchema, MachineQuerySchema,
} from './machine.schemas.js';

const c = initContract();

export const machineContractBase = c.router({
  list: {
    method: 'GET', path: '/machines',
    query: MachineQuerySchema,
    responses: { 200: listResponse(MachineSchema) },
  },
  get: {
    method: 'GET', path: '/machines/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: MachineSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/machines',
    body: MachineCreateSchema,
    responses: { 201: MachineSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/machines/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: MachineUpdateSchema,
    responses: { 200: MachineSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/machines/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
