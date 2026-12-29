// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  ResultPacketSchema, ResultPacketCreateSchema, ResultPacketUpdateSchema, ResultPacketQuerySchema,
} from './resultPacket.schemas.js';

const c = initContract();

export const resultPacketContractBase = c.router({
  list: {
    method: 'GET', path: '/resultPackets',
    query: ResultPacketQuerySchema,
    responses: { 200: listResponse(ResultPacketSchema) },
  },
  get: {
    method: 'GET', path: '/resultPackets/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 200: ResultPacketSchema, 404: errorBody },
  },

  create: {
    method: 'POST', path: '/resultPackets',
    body: ResultPacketCreateSchema,
    responses: { 201: ResultPacketSchema, 422: errorBody },
  },
  update: {
    method: 'PATCH', path: '/resultPackets/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: ResultPacketUpdateSchema,
    responses: { 200: ResultPacketSchema, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE', path: '/resultPackets/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 404: errorBody, 409: errorBody },
  },
});
