// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { listResponse, errorBody } from '@hodor/core/contract';
import {
  RoleSchema,
  RoleWriteSchema,
  RoleQuerySchema,
  CapabilityGroupSchema,
} from './role.schemas.js';

const c = initContract();

export const roleContractBase = c.router({
  list: {
    method: 'GET',
    path: '/roles',
    query: RoleQuerySchema,
    responses: { 200: listResponse(RoleSchema), 403: errorBody },
  },
  // The declared capability catalog (capabilities.gen.ts), grouped by
  // module — what the role form renders.
  listCapabilities: {
    method: 'GET',
    path: '/capabilities',
    responses: { 200: z.object({ groups: z.array(CapabilityGroupSchema) }), 403: errorBody },
  },
  // Declared capabilities that no role holds — the report hodor's own
  // capability decision attached to itself. Gated on role:read, not '*':
  // role WRITES are superuser-only, but the person who hits an ungranted
  // model is usually an admin-role user, and a report only superusers can
  // see reaches the wrong person.
  unheldCapabilities: {
    method: 'GET',
    path: '/capabilities/unheld',
    responses: {
      200: z.object({
        /** Keys no role holds and that are not declared reserved. */
        unheld: z.array(z.string()),
        /** Keys held by nobody ON PURPOSE — reserved for '*' holders. Kept
         *  apart so a deliberate choice never reads as a permanent defect. */
        reserved: z.array(z.string()),
      }),
      403: errorBody,
    },
  },
  create: {
    method: 'POST',
    path: '/roles',
    body: RoleWriteSchema,
    responses: { 201: RoleSchema, 403: errorBody, 422: errorBody },
  },
  update: {
    // Full-role write (name + capability set) — the role form's save.
    method: 'PUT',
    path: '/roles/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    body: RoleWriteSchema,
    responses: { 200: RoleSchema, 403: errorBody, 404: errorBody, 422: errorBody },
  },
  remove: {
    method: 'DELETE',
    path: '/roles/:id',
    pathParams: z.object({ id: z.coerce.number().int() }),
    responses: { 204: c.noBody(), 403: errorBody, 404: errorBody, 422: errorBody },
  },
});
