import { defineJob } from '@hodor/core';
import { repoChangesService } from './repoChanges.service.js';

// PLACEHOLDER, not measured: how often watched repos are looked at. Fifteen
// minutes is a guess at "soon enough to matter, rare enough not to nag a
// remote"; replace it once the operator says how fresh the news should be.
const EVERY_MS = 15 * 60_000;

export const repoChangesJob = defineJob<Record<string, never>>({
  name: 'sync.repo-changes',
  attempts: 1,
  schedule: { every: EVERY_MS, payload: {} },
  async handler(_payload, ctx) {
    const results = await repoChangesService.check();
    const unread = results.filter((result) => result.changes === null);
    ctx.run.note(
      `looked at ${results.length} folder(s); ${results.filter((r) => r.changes?.length).length} changed; ${unread.length} could not be read`,
    );
  },
});
