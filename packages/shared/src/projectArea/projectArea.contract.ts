import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { errorBody } from '@hodor/core/contract';
import { projectAreaContractBase } from './projectArea.contract.base.js';

// Owned forever. The base is the record admin; `propose` has Mycroft look
// through a project's repos and propose its areas, for the operator to confirm.

const c = initContract();

export const ProposeAreasSchema = z.object({
  project_id: z.number().int(),
  /** The repos to look in; the project's own (or its area's) when left out. */
  repo_ids: z.array(z.number().int()).nullable().optional(),
});

export const ProposedAreasSchema = z.object({
  project: z.string(),
  proposed: z.array(
    z.object({ repo: z.string(), path: z.string(), what: z.string(), why: z.string() }),
  ),
  note: z.string().nullable(),
});

export const projectAreaContract = c.router({
  ...projectAreaContractBase,
  propose: {
    method: 'POST',
    path: '/projectAreas/propose',
    body: ProposeAreasSchema,
    responses: { 200: ProposedAreasSchema, 404: errorBody },
  },
});
