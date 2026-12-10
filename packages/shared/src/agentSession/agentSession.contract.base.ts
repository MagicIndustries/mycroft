// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  AgentSessionSchema, AgentSessionCreateSchema, AgentSessionUpdateSchema, AgentSessionQuerySchema,
} from './agentSession.schemas.js';

const c = initContract();

export const agentSessionContractBase = c.router({
  list: {
    method: 'GET', path: '/agentSessions',
    query: AgentSessionQuerySchema,
    responses: { 200: listResponse(AgentSessionSchema) },
  },
  get: {
    method: 'GET', path: '/agentSessions/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: AgentSessionSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/agentSessions',
    body: AgentSessionCreateSchema,
    responses: { 201: AgentSessionSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/agentSessions/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: AgentSessionUpdateSchema,
    responses: { 200: AgentSessionSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/agentSessions/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
